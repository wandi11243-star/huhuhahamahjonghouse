<?php

declare(strict_types=1);

namespace App\Modules\Venue\Services;

use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Support\AuditLogger;
use App\Support\BusinessDay;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Reservasi meja beserta uang muka (DP): kewajiban sampai dipakai bayar, hangus, atau dikembalikan.
 */
class ReservationService
{
    public function __construct(
        private readonly JournalService $journals,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(string $day, int $days): array
    {
        [$from] = BusinessDay::range($day, 0);

        return DB::table('reservations as r')->leftJoin('venue_tables as t', 't.id', '=', 'r.table_id')->leftJoin('members as m', 'm.id', '=', 'r.member_id')
            ->where('r.start_at', '>=', $from)->where('r.start_at', '<', $from->addDays($days))->orderBy('r.start_at')
            ->get(['r.*', 't.name as table_name', 'm.nickname'])->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * @param  array{id?: int|null, table_id?: int|null, member_id?: int|null, name: string, phone?: string|null, date: string, time: string, duration_min?: int|null, pax?: int|null, note?: string|null}  $x
     */
    public function save(array $x, Staff $staff): void
    {
        $start = CarbonImmutable::parse("{$x['date']} {$x['time']}:00", BusinessDay::ZONE)->utc();
        // Reservasi minimal 1 jam, sama dengan sewa meja minimal.
        $duration = max(60, (int) ($x['duration_min'] ?? 120));
        $tableId = ! empty($x['table_id']) ? (int) $x['table_id'] : null;
        $id = (int) ($x['id'] ?? 0);

        DB::transaction(function () use ($x, $start, $duration, $tableId, $id, $staff): void {
            $this->assertFree($tableId, $start, $duration, $id);
            $row = [
                'table_id' => $tableId, 'member_id' => ! empty($x['member_id']) ? (int) $x['member_id'] : null, 'name' => trim($x['name']),
                'phone' => $x['phone'] ?? '', 'start_at' => $start, 'duration_min' => $duration, 'pax' => max(1, (int) ($x['pax'] ?? 4)), 'note' => (string) ($x['note'] ?? ''),
            ];
            if ($id > 0) {
                DB::table('reservations')->where('id', $id)->exists() || throw DomainFail::notFound('Reservasi tidak ditemukan.');
                DB::table('reservations')->where('id', $id)->update($row);

                return;
            }
            DB::table('reservations')->insert($row + ['staff_id' => $staff->id, 'created_at' => now()]);
        });
    }

    public function setStatus(int $id, string $status): void
    {
        DB::transaction(function () use ($id, $status): void {
            $r = DB::table('reservations')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Reservasi tidak ditemukan.');
            if ($status === 'aktif') {
                $this->assertFree($r->table_id === null ? null : (int) $r->table_id, CarbonImmutable::parse($r->start_at, 'UTC'), (int) $r->duration_min, $id);
            }
            DB::table('reservations')->where('id', $id)->update(['status' => $status]);
        });
    }

    private function assertFree(?int $tableId, CarbonImmutable $start, int $duration, int $exceptId): void
    {
        if ($tableId === null) {
            return;
        }
        $clash = DB::table('reservations')->where('table_id', $tableId)->where('status', 'aktif')->where('id', '!=', $exceptId)
            ->where('start_at', '<', $start->addMinutes($duration))
            ->whereRaw('DATE_ADD(start_at, INTERVAL duration_min MINUTE) > ?', [$start])->lockForUpdate()->first();
        if ($clash !== null) {
            throw DomainFail::conflict("Meja itu sudah dipesan {$clash->name} di jam yang bertabrakan.");
        }
    }

    /**
     * Catat DP (tanpa $action) atau proses DP yang sudah dibayar: hangus atau kembalikan.
     */
    public function dp(int $id, ?int $amount, string $method, ?string $action, Staff $staff): void
    {
        $day = $this->journals->assertOpen();
        DB::transaction(function () use ($id, $amount, $method, $action, $staff, $day): void {
            $r = DB::table('reservations')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Reservasi tidak ditemukan.');
            if ($action === null) {
                if ($r->dp_status !== 'tidak') {
                    throw DomainFail::conflict('DP reservasi ini sudah dicatat.');
                }
                $n = (int) $amount;
                if ($n <= 0) {
                    throw new DomainFail('Isi nominal DP.', 422, 'validasi');
                }
                $m = in_array($method, ['tunai', 'qris', 'transfer'], true) ? $method : 'tunai';
                DB::table('reservations')->where('id', $id)->update(['dp_amount' => $n, 'dp_method' => $m, 'dp_status' => 'dibayar', 'dp_day' => $day]);
                $this->journals->post($day, 'dp', $id, "DP reservasi {$r->name}", [[Acc::cashAccount($m), $n, 0], [Acc::DP, 0, $n]], $staff->id);
                $this->audit->record('dp_reservasi', "{$r->name} Rp{$n} {$m}", $staff->id);

                return;
            }
            if ($r->dp_status !== 'dibayar') {
                throw DomainFail::conflict('Tidak ada DP yang bisa diproses.');
            }
            if ($action === 'hangus') {
                DB::table('reservations')->where('id', $id)->update(['dp_status' => 'hangus', 'status' => $r->status === 'aktif' ? 'tidak_datang' : $r->status]);
                $this->journals->post($day, 'dp_hangus', $id, "DP hangus {$r->name}", [[Acc::DP, (int) $r->dp_amount, 0], [Acc::LAIN, 0, (int) $r->dp_amount]], $staff->id);
            } else {
                $m = $method === 'bank' ? 'bank' : 'tunai';
                DB::table('reservations')->where('id', $id)->update(['dp_status' => 'dikembalikan']);
                $this->journals->post($day, 'dp_kembali', $id, "DP dikembalikan {$r->name}", [[Acc::DP, (int) $r->dp_amount, 0], [Acc::cashAccount($m), 0, (int) $r->dp_amount]], $staff->id);
            }
            $this->audit->record("dp_{$action}", "{$r->name} Rp{$r->dp_amount}", $staff->id);
        });
    }
}
