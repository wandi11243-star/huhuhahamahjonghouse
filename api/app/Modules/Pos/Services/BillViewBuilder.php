<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Exceptions\DomainFail;
use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Bentuk tagihan lengkap untuk layar kasir dan meja.
 */
class BillViewBuilder
{
    public function __construct(private readonly SettingsService $settings, private readonly WalletService $wallet) {}

    /**
     * @return array<string, mixed>
     */
    public function make(int $id): array
    {
        $b = DB::table('bills as b')
            ->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')
            ->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
            ->leftJoin('staff as st', 'st.id', '=', 'b.staff_id')
            ->where('b.id', $id)
            ->first(['b.*', 'ts.started_at', 'ts.ended_at', 'ts.mode', 'ts.planned_min', 'ts.pricing', 'ts.table_id', 't.name as table_name', 'st.name as staff_name']);
        if ($b === null) {
            throw DomainFail::notFound('Tagihan tidak ditemukan.');
        }

        $items = DB::table('bill_items as i')->leftJoin('partners as p', 'p.id', '=', 'i.partner_id')
            ->where('i.bill_id', $id)->where('i.voided', false)->orderBy('i.id')->get(['i.*', 'p.name as partner_name']);
        $adjustments = DB::table('bill_adjustments as a')->leftJoin('staff as st', 'st.id', '=', 'a.approved_by')
            ->where('a.bill_id', $id)->orderBy('a.id')->get(['a.*', 'st.name as approved_name']);
        $payments = DB::table('payments as p')->leftJoin('members as m', 'm.id', '=', 'p.member_id')
            ->where('p.bill_id', $id)->orderBy('p.id')->get(['p.*', 'm.nickname']);

        $sitters = $b->session_id === null ? [] : $this->sitters((int) $b->session_id);
        $live = null;
        if ($b->session_id !== null && $b->ended_at === null) {
            $live = TablePricing::charge(
                ['mode' => $b->mode, 'planned_min' => (int) $b->planned_min, 'pricing' => $b->pricing],
                CarbonImmutable::parse($b->started_at, 'UTC'),
                CarbonImmutable::now('UTC'),
            );
        }

        $perPoint = (int) $this->settings->get('points_per_rp', 0);
        $pointBase = (int) $b->total - ($this->settings->get('points_on_partner') ? 0 : (int) $b->partner_amount);
        $row = (array) $b;
        unset($row['pricing']);

        return [
            ...$row,
            'table_lines' => json_decode((string) $b->table_lines, true) ?: [],
            'items' => $items->map(fn (object $r): array => (array) $r)->all(),
            'adjustments' => $adjustments->map(fn (object $r): array => (array) $r)->all(),
            'payments' => $payments->map(fn (object $r): array => (array) $r)->all(),
            'prepaid' => (int) $payments->where('advance', 1)->where('voided', 0)->sum('amount'),
            'split' => $b->split === null ? null : json_decode((string) $b->split, true),
            'live' => $live,
            'game' => $this->game($b->session_id),
            'dp_available' => $b->reservation_id === null || $b->status !== 'open' ? [] : DB::table('reservations')
                ->where('id', $b->reservation_id)->where('dp_status', 'dibayar')->get(['id', 'name', 'dp_amount'])
                ->map(fn (object $r): array => (array) $r)->all(),
            'member' => $b->member_id === null ? null : $this->wallet->brief((int) $b->member_id),
            'seated' => $this->seated($sitters),
            'sitters' => $sitters,
            'points_estimate' => $perPoint > 0 ? intdiv($pointBase, $perPoint) : 0,
        ];
    }

    /**
     * Siapa duduk dari jam berapa sampai jam berapa selama sewa meja ini. Dasar bagi tagihan menurut lama duduk.
     *
     * @return list<array{member_id: int|null, name: string, joined_at: string, left_at: string|null}>
     */
    private function sitters(int $sessionId): array
    {
        return DB::table('game_seats as gs')->join('games as g', 'g.id', '=', 'gs.game_id')->leftJoin('members as m', 'm.id', '=', 'gs.member_id')
            ->where('g.session_id', $sessionId)->where('g.status', '!=', 'batal')->orderBy('gs.joined_at')->orderBy('gs.id')
            ->get(['gs.member_id', 'gs.seat', 'm.nickname', 'gs.guest_name', 'gs.joined_at', DB::raw('COALESCE(gs.left_at, g.ended_at) AS left_at')])
            ->map(fn (object $r): array => [
                'member_id' => $r->member_id === null ? null : (int) $r->member_id,
                'name' => $r->nickname ?? $r->guest_name ?? 'Kursi '.($r->seat + 1),
                'joined_at' => $r->joined_at, 'left_at' => $r->left_at,
            ])->all();
    }

    /**
     * @param  list<array{member_id: int|null, name: string, joined_at: string, left_at: string|null}>  $sitters
     * @return list<array<string, mixed>>
     */
    private function seated(array $sitters): array
    {
        $ids = array_values(array_unique(array_filter(array_column($sitters, 'member_id'))));

        return array_values(array_filter(array_map(fn (int $id): ?array => $this->wallet->brief($id), $ids)));
    }

    /**
     * @return array{id: int, hands: int}|null
     */
    private function game(?int $sessionId): ?array
    {
        $id = $sessionId === null ? null : DB::table('games')->where('session_id', $sessionId)->where('status', '!=', 'batal')->orderByDesc('id')->value('id');

        return $id === null ? null : ['id' => (int) $id, 'hands' => DB::table('hands')->where('game_id', $id)->where('status', '!=', 'batal')->whereIn('kind', ['menang', 'seri'])->count()];
    }
}
