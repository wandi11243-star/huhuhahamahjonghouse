<?php

declare(strict_types=1);

namespace App\Modules\Member\Services;

use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\DB;

/**
 * Dompet yang dilihat member sendiri: saldo, poin, jam, voucher, riwayat, dan aturan yang berlaku.
 */
class MemberWallet
{
    private const MOVE_LABEL = ['topup' => 'Isi saldo', 'bonus' => 'Bonus isi saldo', 'bayar' => 'Bayar tagihan', 'refund' => 'Pengembalian', 'batal' => 'Tagihan dibatalkan'];

    public function __construct(private readonly WalletService $wallet, private readonly SettingsService $settings, private readonly RewardService $rewards) {}

    /**
     * @return array<string, mixed>
     */
    public function make(int $memberId): array
    {
        $s = $this->settings->all();
        $m = DB::table('members')->where('id', $memberId)->first(['id', 'name', 'nickname', 'member_code', 'avatar']);
        $hours = $this->wallet->hoursOf($memberId);
        $vouchers = DB::table('vouchers')->where('member_id', $memberId)->orderByDesc('id')->limit(20)->get(['id', 'code', 'name', 'kind', 'status', 'expires_at', 'created_at']);

        return [
            ...(array) $m,
            'balance' => $this->wallet->balanceOf($memberId), 'points' => $this->wallet->pointsOf($memberId),
            'tier' => $this->wallet->tierFor($this->wallet->spendOf($memberId)), 'hours' => $hours['minutes'],
            'packs' => DB::table('hour_packs')->where('active', true)->orderBy('minutes')->get(['id', 'name', 'minutes', 'price', 'bonus_points'])->all(),
            'vouchers' => $vouchers->map(fn (object $v): array => (array) $v + ['usable' => $v->status === 'aktif' && ($v->expires_at === null || $v->expires_at > now()->toDateTimeString())])->all(),
            'moves' => DB::table('deposit_moves')->where('member_id', $memberId)->orderByDesc('id')->limit(30)->get(['id', 'kind', 'amount', 'method', 'bill_id', 'occurred_at'])
                ->map(fn (object $x): array => (array) $x + ['label' => self::MOVE_LABEL[$x->kind] ?? $x->kind])->all(),
            'point_moves' => DB::table('loyalty_moves')->where('member_id', $memberId)->orderByDesc('id')->limit(30)->get(['id', 'kind', 'points', 'bill_id', 'note', 'occurred_at'])
                ->map(fn (object $x): array => (array) $x + ['label' => $x->note !== '' ? $x->note : $x->kind])->all(),
            'hour_moves' => DB::table('hour_moves')->where('member_id', $memberId)->orderByDesc('id')->limit(30)->get(['id', 'kind', 'minutes', 'note', 'occurred_at'])
                ->map(fn (object $x): array => (array) $x + ['label' => $x->note !== '' ? $x->note : $x->kind])->all(),
            'rewards' => array_map(fn (array $r): array => ['id' => $r['id'], 'name' => $r['name'], 'points' => $r['points'], 'kind' => $r['kind'], 'minutes' => $r['minutes']], $this->rewards->catalog()),
            'rules' => [
                'points_per_rp' => $s['points_per_rp'], 'deposit_max' => $s['deposit_max'], 'points_visit' => $s['points_visit'], 'points_per_hour' => $s['points_per_hour'],
                'bonus_from' => $s['deposit_bonus_from'], 'bonus_pct' => $s['deposit_bonus_pct'],
                'tiers' => [['name' => 'Silver', 'min' => $s['tier_silver_spend'], 'disc' => $s['tier_silver_disc']], ['name' => 'Gold', 'min' => $s['tier_gold_spend'], 'disc' => $s['tier_gold_disc']]],
            ],
        ];
    }
}
