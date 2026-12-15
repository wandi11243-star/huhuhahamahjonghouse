<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Services;

use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Tetangga (penitip makanan): saldo yang belum disetor, penyimpanan data, dan penyetoran.
 */
class PartnerService
{
    public function __construct(private readonly JournalService $journals, private readonly AuditLogger $audit) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function balances(?int $onlyId = null): array
    {
        $q = DB::table('partners as p')
            ->leftJoin('bill_items as i', function ($j): void {
                $j->on('i.partner_id', '=', 'p.id')->where('i.voided', false)->whereNull('i.settlement_id')
                    ->whereNotIn('i.status', ['menunggu', 'ditolak'])
                    ->whereIn('i.bill_id', DB::table('bills')->where('status', 'paid')->select('id'));
            })
            ->groupBy('p.id', 'p.name', 'p.phone', 'p.commission_pct', 'p.active')->orderBy('p.id')
            ->selectRaw('p.id, p.name, p.phone, p.commission_pct, p.active, COALESCE(SUM(i.price*i.qty),0) AS gross,
                COALESCE(ROUND(SUM(i.price*i.qty*i.commission_pct/100)),0) AS commission');
        if ($onlyId !== null) {
            $q->where('p.id', $onlyId);
        }

        return $q->get()->map(fn (object $r): array => ['gross' => (int) $r->gross, 'commission' => (int) $r->commission, 'payable' => (int) $r->gross - (int) $r->commission] + (array) $r)->all();
    }

    /**
     * @return array{partners: list<array<string, mixed>>, history: list<object>}
     */
    public function overview(): array
    {
        $history = DB::table('partner_settlements as s')->join('partners as p', 'p.id', '=', 's.partner_id')
            ->orderByDesc('s.occurred_at')->limit(20)->get(['s.*', 'p.name'])->all();

        // Tetangga yang sudah dinonaktifkan tetap tampil selama masih ada uang yang belum disetor.
        $partners = array_values(array_filter($this->balances(), fn (array $p): bool => (bool) $p['active'] || $p['gross'] > 0));

        return ['partners' => $partners, 'history' => $history];
    }

    /**
     * @param  array{id?: int|null, name: string, phone?: string|null, commission_pct?: int|float|null, active?: bool|null}  $x
     */
    public function save(array $x): void
    {
        $row = ['name' => trim($x['name']), 'phone' => $x['phone'] ?? '', 'commission_pct' => min(100, max(0, (float) ($x['commission_pct'] ?? 0)))];
        if (! empty($x['id'])) {
            if (! DB::table('partners')->where('id', $x['id'])->exists()) {
                throw DomainFail::notFound('Tetangga tidak ditemukan.');
            }
            DB::table('partners')->where('id', $x['id'])->update($row + ['active' => ($x['active'] ?? true) !== false]);

            return;
        }
        DB::table('partners')->insert($row);
    }

    public function settle(int $id, string $method, Staff $staff): void
    {
        $day = $this->journals->assertOpen();
        DB::transaction(function () use ($id, $method, $staff, $day): void {
            DB::table('partners')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Tetangga tidak ditemukan.');
            $row = $this->balances($id)[0];
            if ((int) $row['gross'] === 0) {
                throw DomainFail::conflict('Belum ada penjualan yang perlu disetor.');
            }
            $paid = (int) $row['gross'] - (int) $row['commission'];
            $sid = DB::table('partner_settlements')->insertGetId([
                'partner_id' => $id, 'gross' => $row['gross'], 'commission' => $row['commission'], 'paid' => $paid, 'method' => $method,
                'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
            DB::table('bill_items')->where('partner_id', $id)->where('voided', false)->whereNull('settlement_id')
                ->whereNotIn('status', ['menunggu', 'ditolak'])->whereIn('bill_id', DB::table('bills')->where('status', 'paid')->select('id'))
                ->update(['settlement_id' => $sid]);
            $this->journals->post($day, 'setor_tetangga', $sid, "Setor ke {$row['name']}", [
                [Acc::UTANG_TETANGGA, $paid, 0], [Acc::cashAccount($method === 'bank' ? 'bank' : 'tunai'), 0, $paid],
            ]);
            $this->audit->record('setor_tetangga', "{$row['name']} Rp{$paid}", $staff->id);
        });
    }
}
