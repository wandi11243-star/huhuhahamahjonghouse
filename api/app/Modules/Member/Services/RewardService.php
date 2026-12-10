<?php

declare(strict_types=1);

namespace App\Modules\Member\Services;

use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Pos\Services\BillAdjustments;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use App\Support\BusinessDay;
use Illuminate\Support\Facades\DB;

/**
 * Hadiah loyalty (katalog), penukaran poin di halaman member, dan voucher pemberian staf.
 */
class RewardService
{
    public function __construct(
        private readonly WalletService $wallet,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function catalog(): array
    {
        return DB::table('rewards as r')->leftJoin('products as p', 'p.id', '=', 'r.product_id')->where('r.active', true)->orderBy('r.points')
            ->get(['r.*', 'p.name as product_name', 'p.price as product_price'])->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * @param  array{id?: int|null, name: string, points: int, kind: string, value?: int|null, product_id?: int|null, minutes?: int|null, active?: bool|null}  $x
     */
    public function save(array $x): void
    {
        $kind = $x['kind'];
        if ($kind === 'potongan' && (int) ($x['value'] ?? 0) <= 0) {
            throw new DomainFail('Isi nilai potongan.', 422, 'validasi');
        }
        if ($kind === 'jam' && (int) ($x['minutes'] ?? 0) < 15) {
            throw new DomainFail('Isi menit jam main.', 422, 'validasi');
        }
        if ($kind === 'produk' && ! DB::table('products')->where('id', $x['product_id'] ?? 0)->where('active', true)->exists()) {
            throw new DomainFail('Pilih produk hadiah.', 422, 'validasi');
        }
        $row = [
            'name' => trim($x['name']), 'points' => $x['points'], 'kind' => $kind,
            'value' => $kind === 'potongan' ? (int) $x['value'] : 0, 'product_id' => $kind === 'produk' ? $x['product_id'] : null,
            'minutes' => $kind === 'jam' ? (int) $x['minutes'] : 0,
        ];
        if (! empty($x['id'])) {
            DB::table('rewards')->where('id', $x['id'])->exists() || throw DomainFail::notFound('Hadiah tidak ditemukan.');
            DB::table('rewards')->where('id', $x['id'])->update($row + ['active' => ($x['active'] ?? true) !== false]);

            return;
        }
        DB::table('rewards')->insert($row);
    }

    /**
     * @return array{code: string|null, kind: string, name: string, minutes: int}
     */
    public function redeem(int $memberId, int $rewardId, ?Staff $staff): array
    {
        return DB::transaction(function () use ($memberId, $rewardId, $staff): array {
            $member = DB::table('members')->where('id', $memberId)->where('blocked', false)->lockForUpdate()->first()
                ?? throw DomainFail::notFound('Member tidak ditemukan atau diblokir.');
            $r = DB::table('rewards')->where('id', $rewardId)->where('active', true)->first() ?? throw DomainFail::notFound('Hadiah tidak ditemukan.');
            $points = $this->wallet->pointsOf((int) $member->id);
            if ($points < $r->points) {
                throw DomainFail::conflict("Poin belum cukup: punya {$points}, butuh {$r->points}.");
            }
            $now = now();
            $code = null;
            if ($r->kind === 'jam') {
                DB::table('hour_moves')->insert([
                    'member_id' => $memberId, 'kind' => 'voucher', 'minutes' => $r->minutes, 'value' => 0, 'note' => "Tukar poin: {$r->name}",
                    'business_day' => BusinessDay::of($now, (int) $this->settings->get('day_cutoff', 0)), 'staff_id' => $staff?->id, 'occurred_at' => $now,
                ]);
            } else {
                $code = BillAdjustments::voucherCode();
                DB::table('vouchers')->insert([
                    'code' => $code, 'member_id' => $memberId, 'name' => $r->name, 'kind' => $r->kind, 'value' => $r->value, 'product_id' => $r->product_id,
                    'source' => 'tukar', 'points' => $r->points, 'expires_at' => $now->copy()->addDays(30), 'staff_id' => $staff?->id, 'created_at' => $now,
                ]);
            }
            DB::table('loyalty_moves')->insert([
                'member_id' => $memberId, 'kind' => 'tukar', 'points' => -$r->points, 'note' => "Tukar: {$r->name}", 'staff_id' => $staff?->id, 'occurred_at' => $now,
            ]);

            return ['code' => $code, 'kind' => $r->kind, 'name' => $r->name, 'minutes' => (int) $r->minutes];
        });
    }

    /**
     * @param  array{name: string, kind?: string|null, value?: int|null, product_id?: int|null, minutes?: int|null, days?: int|null}  $x
     */
    public function grant(int $memberId, array $x, Staff $staff): void
    {
        DB::table('members')->where('id', $memberId)->exists() || throw DomainFail::notFound('Member tidak ditemukan.');
        $kind = in_array($x['kind'] ?? null, ['potongan', 'produk', 'jam'], true) ? $x['kind'] : 'potongan';
        $name = trim($x['name']);
        $now = now();
        if ($kind === 'jam') {
            DB::table('hour_moves')->insert([
                'member_id' => $memberId, 'kind' => 'voucher', 'minutes' => max(15, (int) ($x['minutes'] ?? 0)), 'value' => 0, 'note' => $name,
                'business_day' => $this->settings->today(), 'staff_id' => $staff->id, 'occurred_at' => $now,
            ]);
        } else {
            DB::table('vouchers')->insert([
                'code' => BillAdjustments::voucherCode(), 'member_id' => $memberId, 'name' => $name, 'kind' => $kind,
                'value' => $kind === 'potongan' ? (int) ($x['value'] ?? 0) : 0, 'product_id' => $kind === 'produk' ? ($x['product_id'] ?? null) : null,
                'source' => 'staf', 'expires_at' => (int) ($x['days'] ?? 0) > 0 ? $now->copy()->addDays((int) $x['days']) : null, 'staff_id' => $staff->id, 'created_at' => $now,
            ]);
        }
        $this->audit->record('beri_voucher', "{$memberId}: {$name}", $staff->id);
    }

    /**
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $s = $this->settings->all();
        $since = now()->subDays((int) $s['tier_window_days']);
        $tiers = ['member' => 0, 'silver' => 0, 'gold' => 0];
        $spend = DB::table('members as m')->leftJoin('payments as p', function ($j) use ($since): void {
            $j->on('p.member_id', '=', 'm.id')->where('p.voided', false)->where('p.occurred_at', '>=', $since);
        })->where('m.blocked', false)->groupBy('m.id')->selectRaw('COALESCE(SUM(p.amount),0) AS spend')->pluck('spend');
        foreach ($spend as $v) {
            $tiers[$this->wallet->tierFor((int) $v)['key']]++;
        }

        return [
            'tiers' => $tiers,
            'points' => DB::table('loyalty_moves')->selectRaw("COALESCE(SUM(points),0) AS outstanding, COALESCE(SUM(CASE WHEN points>0 AND kind!='batal' THEN points END),0) AS earned, COALESCE(SUM(CASE WHEN kind='tukar' THEN -points END),0) AS redeemed")->first(),
            'by_source' => DB::table('loyalty_moves')->where('points', '>', 0)->whereIn('kind', ['belanja', 'datang', 'jam', 'game'])->groupBy('kind')->selectRaw('kind, SUM(points) AS points')->get(),
            'top_rewards' => DB::table('vouchers')->where('source', 'tukar')->where('status', '!=', 'batal')->groupBy('name')->orderByDesc('n')->selectRaw('name, COUNT(*) AS n')->get(),
            'vouchers' => DB::table('vouchers')->where('status', 'aktif')->selectRaw('COUNT(*) AS n, COALESCE(SUM(value),0) AS value')->first(),
            'hours' => DB::table('hour_moves')->selectRaw('COALESCE(SUM(minutes),0) AS minutes, COALESCE(SUM(value),0) AS value')->first(),
        ];
    }
}
