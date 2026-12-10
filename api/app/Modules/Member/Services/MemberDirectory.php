<?php

declare(strict_types=1);

namespace App\Modules\Member\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\Phone;
use Illuminate\Support\Facades\DB;

/**
 * Daftar, pencarian, dan halaman detail member untuk kasir.
 */
class MemberDirectory
{
    public function __construct(private readonly WalletService $wallet, private readonly SettingsService $settings) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function search(string $q, string $sort): array
    {
        $s = $this->settings->all();
        $now = now();
        $since = $now->copy()->subDays((int) $s['tier_window_days']);
        $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q).'%';
        $order = $sort === 'main' ? 'play DESC' : 'm.created_at DESC';

        $rows = DB::select(
            "SELECT m.id, m.name, m.nickname, m.phone, m.member_code, m.avatar, m.blocked, m.created_at,
                (SELECT COUNT(DISTINCT gs.game_id) FROM game_seats gs WHERE gs.member_id = m.id) AS games,
                (SELECT COALESCE(SUM(TIMESTAMPDIFF(SECOND, gs.joined_at, COALESCE(gs.left_at, ?))), 0) / 60 FROM game_seats gs WHERE gs.member_id = m.id) AS play,
                (SELECT MAX(gs.joined_at) FROM game_seats gs WHERE gs.member_id = m.id) AS last_play,
                (SELECT code FROM nfc_tags t WHERE t.member_id = m.id) AS tag,
                (SELECT COALESCE(SUM(amount), 0) FROM deposit_moves d WHERE d.member_id = m.id) AS balance,
                (SELECT COALESCE(SUM(points), 0) FROM loyalty_moves l WHERE l.member_id = m.id) AS points,
                (SELECT COALESCE(SUM(minutes), 0) FROM hour_moves h WHERE h.member_id = m.id) AS hours,
                (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.member_id = m.id AND p.voided = 0 AND p.occurred_at >= ?) AS spend
             FROM members m WHERE m.name LIKE ? OR m.nickname LIKE ? OR m.phone LIKE ? OR m.member_code = ?
             ORDER BY {$order} LIMIT 300",
            [$now, $since, $like, $like, $like, strtoupper($q)],
        );

        return array_map(fn (object $r): array => (array) $r
            + ['tier' => $this->wallet->tierFor((int) $r->spend)]
            + ['play' => (int) round((float) $r->play)], $rows);
    }

    /**
     * @return array<string, mixed>
     */
    public function lookup(string $code): array
    {
        $code = trim($code);
        if (preg_match('#/k/([^/?\#]+)#', $code, $m) === 1) {
            $code = $m[1];
        }
        $id = DB::table('members as m')->leftJoin('nfc_tags as t', 't.member_id', '=', 'm.id')
            ->where(fn ($q) => $q->where('m.member_code', strtoupper($code))->orWhere('t.code', $code)->orWhere('m.phone', Phone::normalize($code)))
            ->value('m.id');

        return $this->wallet->brief((int) $id) ?? throw DomainFail::notFound('Member tidak ditemukan.');
    }

    /**
     * @return array<string, mixed>
     */
    public function detail(int $id): array
    {
        $m = $this->wallet->brief($id) ?? throw DomainFail::notFound('Member tidak ditemukan.');
        $s = $this->settings->all();

        return $m + [
            'moves' => DB::table('deposit_moves as d')->leftJoin('staff as st', 'st.id', '=', 'd.staff_id')->where('d.member_id', $id)->orderByDesc('d.id')->limit(50)->get(['d.*', 'st.name as staff_name']),
            'point_moves' => DB::table('loyalty_moves')->where('member_id', $id)->orderByDesc('id')->limit(50)->get(),
            'bills' => DB::table('bills as b')->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
                ->where(fn ($q) => $q->where('b.member_id', $id)->orWhereIn('b.id', DB::table('payments')->where('member_id', $id)->select('bill_id')))
                ->orderByDesc('b.id')->limit(20)->get(['b.id', 'b.total', 'b.paid_at', 'b.status', DB::raw('COALESCE(t.name, b.label) AS place')]),
            'tag' => DB::table('nfc_tags')->where('member_id', $id)->value('code'),
            'hour_moves' => DB::table('hour_moves')->where('member_id', $id)->orderByDesc('id')->limit(30)->get(),
            'all_vouchers' => DB::table('vouchers')->where('member_id', $id)->orderByDesc('id')->limit(30)->get(),
            'packs' => DB::table('hour_packs')->where('active', true)->orderBy('minutes')->get(),
            'rules' => ['min' => $s['deposit_min_topup'], 'max' => $s['deposit_max'], 'bonus_from' => $s['deposit_bonus_from'], 'bonus_pct' => $s['deposit_bonus_pct']],
        ];
    }
}
