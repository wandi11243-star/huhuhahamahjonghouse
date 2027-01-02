<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Pengelolaan peringkat oleh pemilik: lihat poin member, reset poin, sembunyikan skor satu game, dan riwayat perubahannya.
 * Tidak ada data hand yang dihapus. Semua perubahan bisa dibatalkan dan tetap tercatat.
 */
class RankAdmin
{
    public const PERIODS = ['malam', 'minggu', 'bulan', 'musim'];

    public function __construct(private readonly Standings $standings, private readonly SettingsService $settings, private readonly AuditLogger $audit) {}

    /**
     * @return array<string, mixed>
     */
    public function overview(string $period, ?string $board): array
    {
        $p = $this->standings->period($period);
        [$from, $to] = $p['range'];
        $main = RuleBook::get((string) $this->settings->get('game_ruleset', 'orama108'))['key'];
        $board = $board !== null && RuleBook::exists($board) ? $board : $main;

        return [
            'period' => $period, 'label' => $p['label'], 'board' => $board, 'rule' => RuleBook::get($board)['name'],
            'boards' => array_map(fn (array $r): array => ['key' => $r['key'], 'label' => $r['name']], RuleBook::all()),
            'rows' => $this->standings->standings($from, $to, $board, night: $period === 'malam'),
            'changes' => $this->changes(),
        ];
    }

    /**
     * Game satu member di periode ini: poin asli dan poin yang masih dihitung di peringkat.
     *
     * @return array<string, mixed>
     */
    public function memberGames(int $memberId, string $period, ?string $board): array
    {
        $nick = DB::table('members')->where('id', $memberId)->value('nickname') ?? throw DomainFail::notFound('Member tidak ditemukan.');
        [$from, $to] = $this->standings->period($period)['range'];
        $board = $board !== null && RuleBook::exists($board) ? $board : RuleBook::get((string) $this->settings->get('game_ruleset', 'orama108'))['key'];
        $base = fn () => DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->join('games as g', 'g.id', '=', 'h.game_id')
            ->where('hs.member_id', $memberId)->where('h.status', 'final')->where('g.ruleset', $board)
            ->where('h.occurred_at', '>=', $from)->where('h.occurred_at', '<', $to);
        $games = $base()->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')
            ->groupBy('g.id', 'g.started_at', 't.name')->orderByDesc('g.started_at')->limit(100)
            ->selectRaw('g.id, g.started_at, t.name AS table_name, SUM(hs.points) AS points, COUNT(*) AS hands, SUM(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN 1 ELSE 0 END) AS wins')->get();
        $counted = $this->standings->visible($base(), $from, $to, $period === 'malam')
            ->groupBy('g.id')->selectRaw('g.id, SUM(hs.points) AS points')->pluck('points', 'id');
        $hidden = DB::table('rank_adjustments')->where('kind', 'hide')->whereNull('undone_at')->where('member_id', $memberId)
            ->whereIn('game_id', $games->pluck('id'))->pluck('id', 'game_id');

        return ['member_id' => $memberId, 'nickname' => $nick, 'games' => $games->map(fn (object $g): array => [
            'game_id' => (int) $g->id, 'started_at' => $g->started_at, 'table_name' => $g->table_name, 'hands' => (int) $g->hands, 'wins' => (int) $g->wins,
            'points' => (int) $g->points, 'counted' => (int) ($counted[$g->id] ?? 0), 'hidden_id' => isset($hidden[$g->id]) ? (int) $hidden[$g->id] : null,
        ])->all()];
    }

    /**
     * Mulai dari 0 lagi. scope malam: hanya peringkat malam ini; semua: semua peringkat. Tanpa member: semua member.
     */
    public function reset(string $scope, ?int $memberId, string $reason, int $staffId): int
    {
        $nick = $memberId !== null ? (DB::table('members')->where('id', $memberId)->value('nickname') ?? throw DomainFail::notFound('Member tidak ditemukan.')) : 'semua member';
        $id = (int) DB::table('rank_adjustments')->insertGetId(['kind' => 'reset', 'scope' => $scope, 'member_id' => $memberId, 'reset_at' => now(),
            'reason' => mb_substr($reason, 0, 255), 'staff_id' => $staffId, 'created_at' => now()]);
        $this->audit->record('reset_peringkat', ($scope === 'malam' ? 'Malam ini' : 'Dari 0').", {$nick}".($reason !== '' ? ": {$reason}" : ''), $staffId);

        return $id;
    }

    /**
     * Skor satu member di satu game tidak dihitung di peringkat mana pun.
     */
    public function hide(int $memberId, int $gameId, string $reason, int $staffId): int
    {
        $nick = DB::table('members')->where('id', $memberId)->value('nickname') ?? throw DomainFail::notFound('Member tidak ditemukan.');
        $played = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->where('h.game_id', $gameId)->where('hs.member_id', $memberId)->exists();
        if (! $played) {
            throw DomainFail::notFound('Member ini tidak punya skor di game itu.');
        }

        return DB::transaction(function () use ($memberId, $gameId, $reason, $staffId, $nick): int {
            if (DB::table('rank_adjustments')->where('kind', 'hide')->whereNull('undone_at')->where('member_id', $memberId)->where('game_id', $gameId)->lockForUpdate()->exists()) {
                throw DomainFail::conflict('Skor game ini sudah disembunyikan.');
            }
            $id = (int) DB::table('rank_adjustments')->insertGetId(['kind' => 'hide', 'member_id' => $memberId, 'game_id' => $gameId,
                'reason' => mb_substr($reason, 0, 255), 'staff_id' => $staffId, 'created_at' => now()]);
            $this->audit->record('sembunyikan_skor', "{$nick}, game #{$gameId}".($reason !== '' ? ": {$reason}" : ''), $staffId);

            return $id;
        });
    }

    /** Batalkan reset atau sembunyikan: skornya dihitung lagi. Barisnya tetap ada di riwayat. */
    public function undo(int $id, int $staffId): void
    {
        DB::transaction(function () use ($id, $staffId): void {
            $row = DB::table('rank_adjustments')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Perubahan tidak ditemukan.');
            if ($row->undone_at !== null) {
                throw DomainFail::conflict('Perubahan ini sudah dibatalkan.');
            }
            DB::table('rank_adjustments')->where('id', $id)->update(['undone_at' => now(), 'undone_by' => $staffId]);
            $this->audit->record('batal_ubah_peringkat', "#{$id}", $staffId);
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function changes(int $limit = 50): array
    {
        return DB::table('rank_adjustments as ra')->leftJoin('members as m', 'm.id', '=', 'ra.member_id')
            ->leftJoin('staff as s', 's.id', '=', 'ra.staff_id')->leftJoin('staff as u', 'u.id', '=', 'ra.undone_by')
            ->leftJoin('games as g', 'g.id', '=', 'ra.game_id')->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')
            ->orderByDesc('ra.id')->limit($limit)
            ->get(['ra.id', 'ra.kind', 'ra.scope', 'ra.member_id', 'ra.game_id', 'ra.reason', 'ra.created_at', 'ra.undone_at',
                'm.nickname', 's.name as staff_name', 'u.name as undone_name', 'g.started_at as game_at', 't.name as table_name'])
            ->map(fn (object $r): array => (array) $r)->all();
    }
}
