<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use App\Support\BusinessDay;
use App\Support\Season;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Peringkat (malam, minggu, bulan, musim), kartu pemain, cek pola main, dan penetapan juara musim.
 */
class Standings
{
    /** Papan jam bermain, di samping satu papan skor per aturan main. */
    public const HOURS_BOARD = 'jam';

    /** Satu kali duduk dihitung paling lama 12 jam, supaya game yang lupa ditutup tidak menguasai papan jam. */
    private const MAX_SEAT_SECONDS = 43200;

    public function __construct(private readonly SettingsService $settings, private readonly AuditLogger $audit) {}

    /**
     * @return array{range: array{0: CarbonImmutable, 1: CarbonImmutable}, label: string, season: string|null}
     */
    public function period(string $period, ?string $key = null, int $offset = 0): array
    {
        $now = CarbonImmutable::now();
        $local = $now->setTimezone(BusinessDay::ZONE);
        if ($period === 'malam') {
            return ['range' => BusinessDay::range($key ?: $this->settings->today(), (int) $this->settings->get('day_cutoff', 0)), 'label' => 'Malam ini', 'season' => null];
        }
        if ($period === 'minggu') {
            $start = $local->startOfWeek()->addWeeks(min(0, $offset));

            return ['range' => [$start->utc(), $start->addWeek()->utc()], 'label' => 'Minggu ini', 'season' => null];
        }
        if ($period === 'bulan') {
            $start = $local->startOfMonth()->addMonths(min(0, $offset));

            return ['range' => [$start->utc(), $start->addMonth()->utc()], 'label' => 'Bulan ini', 'season' => null];
        }
        $k = $key ?: Season::key($now);
        $range = Season::range($k) ?? throw new DomainFail('Musim tidak dikenal.', 422, 'validasi');

        return ['range' => $range, 'label' => "Musim {$k}", 'season' => $k];
    }

    /**
     * Skor yang disembunyikan pemilik tidak dihitung (lihat rank_adjustments). Reset "malam" hanya berlaku di papan malam
     * ($night) untuk malam yang sama; reset "semua" berlaku di semua papan. Data hand tetap utuh.
     */
    public function visible(Builder $q, CarbonImmutable $from, CarbonImmutable $to, bool $night = false, string $hs = 'hs', string $h = 'h', string $owner = 'member_id'): Builder
    {
        return $q->whereNotExists(fn (Builder $s) => $s->from('rank_adjustments as ra')->whereNull('ra.undone_at')->selectRaw('1')
            ->where(fn (Builder $w) => $w
                ->where(fn (Builder $r) => $r->where('ra.kind', 'reset')
                    ->where(fn (Builder $m) => $m->whereNull('ra.member_id')->orWhereColumn('ra.member_id', "{$hs}.{$owner}"))
                    ->whereColumn("{$h}.occurred_at", '<', 'ra.reset_at')
                    ->where(fn (Builder $sc) => $sc->where('ra.scope', 'semua')
                        ->when($night, fn (Builder $x) => $x->orWhere(fn (Builder $y) => $y->where('ra.scope', 'malam')->where('ra.reset_at', '>=', $from)->where('ra.reset_at', '<', $to)))))
                ->orWhere(fn (Builder $r) => $r->where('ra.kind', 'hide')->whereColumn('ra.member_id', "{$hs}.{$owner}")->whereColumn('ra.game_id', "{$h}.game_id"))));
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function standings(CarbonImmutable $from, CarbonImmutable $to, ?string $ruleset = null, ?int $eventId = null, bool $night = false): array
    {
        $q = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->join('games as g', 'g.id', '=', 'h.game_id')->join('members as m', 'm.id', '=', 'hs.member_id')
            ->where('h.status', 'final')->where('g.ruleset', $ruleset ?? (string) $this->settings->get('game_ruleset', 'orama108'))
            ->where('h.occurred_at', '>=', $from)->where('h.occurred_at', '<', $to)->where('m.blocked', false);
        $rows = $this->visible($q, $from, $to, $night)
            ->whereNotIn('m.id', DB::table('rank_exclusions')->where('season', Season::key($from))->select('member_id'))
            ->when($eventId !== null, fn ($q) => $q->where('g.event_id', $eventId))
            ->groupBy('m.id', 'm.nickname', 'm.avatar')->orderByDesc('points')->orderByDesc('wins')->orderBy('games')->orderBy('m.id')
            ->selectRaw("m.id AS member_id, m.nickname, m.avatar, SUM(hs.points) AS points, COUNT(DISTINCT h.game_id) AS games,
                SUM(CASE WHEN h.kind IN ('menang','seri') AND hs.played_by = hs.member_id THEN 1 ELSE 0 END) AS hands,
                SUM(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN 1 ELSE 0 END) AS wins,
                COALESCE(MAX(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN h.faan END), 0) AS best")
            ->get();

        $rank = 0;
        $prev = null;
        $out = [];
        foreach ($rows as $i => $r) {
            if ($prev === null || (int) $r->points !== $prev) {
                $rank = $i + 1;
                $prev = (int) $r->points;
            }
            $out[] = ['member_id' => (int) $r->member_id, 'nickname' => $r->nickname, 'avatar' => $r->avatar, 'points' => (int) $r->points, 'games' => (int) $r->games,
                'hands' => (int) $r->hands, 'wins' => (int) $r->wins, 'best' => (int) $r->best, 'rank' => $rank];
        }

        return $out;
    }

    /**
     * Lama duduk di meja per member, untuk game yang mulai di rentang ini. Member diblokir atau dikeluarkan tidak ikut.
     *
     * @return list<array{member_id: int, nickname: string, avatar: string, minutes: int, games: int, rank: int}>
     */
    public function hours(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $rows = DB::table('games as g')->join('game_seats as gs', 'gs.game_id', '=', 'g.id')->join('members as m', 'm.id', '=', 'gs.member_id')
            ->where('g.started_at', '>=', $from)->where('g.started_at', '<', $to)->where('g.status', '!=', 'batal')->where('m.blocked', false)
            ->whereNotIn('m.id', DB::table('rank_exclusions')->where('season', Season::key($from))->select('member_id'))
            ->groupBy('m.id', 'm.nickname', 'm.avatar')->orderByDesc('seconds')->orderBy('games')->orderBy('m.id')->limit(100)
            ->selectRaw('m.id AS member_id, m.nickname, m.avatar, COUNT(DISTINCT gs.game_id) AS games,
                SUM(LEAST(GREATEST(TIMESTAMPDIFF(SECOND, gs.joined_at, COALESCE(gs.left_at, g.ended_at, ?)), 0), ?)) AS seconds', [now(), self::MAX_SEAT_SECONDS])
            ->get();

        $rank = 0;
        $prev = null;
        $out = [];
        foreach ($rows as $i => $r) {
            $minutes = intdiv((int) $r->seconds, 60);
            if ($minutes !== $prev) {
                $rank = $i + 1;
                $prev = $minutes;
            }
            $out[] = ['member_id' => (int) $r->member_id, 'nickname' => $r->nickname, 'avatar' => $r->avatar, 'minutes' => $minutes, 'games' => (int) $r->games, 'rank' => $rank];
        }

        return $out;
    }

    /**
     * Papan yang bisa dipilih: aturan utama venue, aturan lain yang dimainkan di rentang ini, lalu jam bermain.
     *
     * @return list<array{key: string, label: string}>
     */
    private function boardChoices(string $main, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $played = DB::table('games')->where('started_at', '>=', $from)->where('started_at', '<', $to)->where('status', '!=', 'batal')->distinct()->pluck('ruleset')->all();
        $choices = [];
        foreach (array_column(RuleBook::all(), 'name', 'key') as $key => $name) {
            if ($key === $main) {
                array_unshift($choices, ['key' => $key, 'label' => $name]);
            } elseif (in_array($key, $played, true)) {
                $choices[] = ['key' => $key, 'label' => $name];
            }
        }
        $choices[] = ['key' => self::HOURS_BOARD, 'label' => 'Jam bermain'];

        return $choices;
    }

    /**
     * @return list<int>
     */
    public function playingMembers(): array
    {
        return DB::table('game_seats as gs')->join('games as g', 'g.id', '=', 'gs.game_id')->whereNull('gs.left_at')->where('g.status', 'main')
            ->whereNotNull('gs.member_id')->pluck('gs.member_id')->map(fn ($v): int => (int) $v)->all();
    }

    /**
     * Papan peringkat untuk beranda.
     *
     * @return array<string, list<array<string, mixed>>>
     */
    public function boards(): array
    {
        $beginnerMax = (int) $this->settings->get('beginner_max', 30);
        $on = $this->playingMembers();
        $of = fn (string $p): array => $this->standings(...$this->period($p)['range'], night: $p === 'malam');
        $malam = $of('malam');
        $minggu = $of('minggu');
        $musim = $of('musim');
        [$ss, $se] = $this->period('musim')['range'];
        $best = $this->visible(DB::table('hands as h')->join('hand_scores as hs', fn ($j) => $j->on('hs.hand_id', '=', 'h.id')->where('hs.won', true))
            ->join('members as m', 'm.id', '=', 'hs.played_by')->join('games as g', 'g.id', '=', 'h.game_id')
            ->where('h.status', 'final')->where('h.kind', 'menang')->where('g.ruleset', (string) $this->settings->get('game_ruleset', 'orama108'))
            ->where('h.occurred_at', '>=', $ss)->where('h.occurred_at', '<', $se)->where('m.blocked', false), $ss, $se, owner: 'played_by')
            ->orderByDesc('h.faan')->orderBy('h.occurred_at')->limit(10)
            ->get(['m.id as member_id', 'm.nickname', 'm.avatar', 'h.faan as points', 'h.occurred_at'])->map(fn (object $r): array => (array) $r)->all();
        $life = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->where('h.status', 'final')->whereIn('h.kind', ['menang', 'seri'])
            ->whereNotNull('hs.played_by')->groupBy('hs.played_by')->selectRaw('hs.played_by, COUNT(*) AS n')->pluck('n', 'played_by');
        $mark = fn (array $rows): array => array_map(fn (array $r, int $i): array => $r + ['rank' => $i + 1, 'playing' => in_array($r['member_id'], $on, true)], array_slice($rows, 0, 10), array_keys(array_slice($rows, 0, 10)));

        return [
            'malam' => $mark($malam), 'minggu' => $mark($minggu), 'musim' => $mark($musim), 'best_hand' => $mark($best),
            'beginner' => $mark(array_values(array_filter($minggu, fn (array $r): bool => (int) ($life[$r['member_id']] ?? 0) <= $beginnerMax))),
        ];
    }

    /**
     * Peringkat satu periode untuk halaman publik. Tanpa $board, yang tampil adalah aturan utama venue.
     *
     * @return array<string, mixed>
     */
    public function leaderboard(string $period, ?string $key, ?string $board = null): array
    {
        $p = $this->period($period, $key);
        [$from, $to] = $p['range'];
        $main = RuleBook::get((string) $this->settings->get('game_ruleset', 'orama108'))['key'];
        $board ??= $main;
        $isHours = $board === self::HOURS_BOARD;
        $rows = $isHours ? $this->hours($from, $to) : $this->standings($from, $to, $board, night: $period === 'malam');
        $on = $this->playingMembers();
        $out = ['period' => $period, 'label' => $p['label'], 'from' => $from->toDateTimeString(), 'to' => $to->toDateTimeString(),
            'board' => $board, 'boards' => $this->boardChoices($main, $from, $to),
            'rule' => $isHours ? 'Lama duduk di meja' : RuleBook::get($board)['short'],
            'rows' => array_map(fn (array $r): array => $r + ['playing' => in_array($r['member_id'], $on, true)], $rows)];
        // Hadiah musim hanya untuk papan aturan utama.
        if ($p['season'] !== null && $board === $main) {
            $out['key'] = $p['season'];
            $out['awards'] = DB::table('season_awards as a')->join('members as m', 'm.id', '=', 'a.member_id')->where('a.season', $p['season'])
                ->orderBy('a.place')->get(['a.place', 'a.prize', 'a.points', 'm.nickname'])->all();
            $out['min_games'] = (int) $this->settings->get('min_games_season', 10);
            $out['prizes'] = [$this->settings->get('prize_1'), $this->settings->get('prize_2'), $this->settings->get('prize_3')];
        }

        return $out;
    }

    /**
     * @return array{tables: int, playing: int, free_seats: int}
     */
    public function liveInfo(): array
    {
        $tables = DB::table('table_sessions')->whereNull('ended_at')->count();
        $playing = DB::table('game_seats as gs')->join('games as g', 'g.id', '=', 'gs.game_id')->whereNull('gs.left_at')->where('g.status', 'main')->count();

        return ['tables' => $tables, 'playing' => $playing, 'free_seats' => max(0, $tables * 4 - $playing)];
    }

    /**
     * Kartu pemain untuk profil dan halaman publik. Tanpa nomor HP.
     *
     * @return array<string, mixed>
     */
    public function playerCard(object $m, int $page = 1): array
    {
        $week = $this->standings(...$this->period('minggu')['range']);
        $season = $this->period('musim');
        $seas = $this->standings(...$season['range']);
        $games = DB::table('hand_scores as hs')->join('hands as h', fn ($j) => $j->on('h.id', '=', 'hs.hand_id')->where('h.status', '!=', 'batal'))
            ->join('games as g', 'g.id', '=', 'h.game_id')->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')->where('hs.member_id', $m->id)
            ->groupBy('g.id', 'g.started_at', 'g.ended_at', 'g.ruleset', 't.name')->orderByDesc('g.started_at')->orderByDesc('g.id')->forPage($page, 20)
            ->selectRaw('g.id, g.started_at, g.ended_at, g.ruleset, t.name AS table_name, SUM(hs.points) AS points, SUM(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN 1 ELSE 0 END) AS wins, COUNT(*) AS hands')->get();
        $historyTotal = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')
            ->where('hs.member_id', $m->id)->where('h.status', '!=', 'batal')->distinct()->count('h.game_id');
        $life = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->where('hs.member_id', $m->id)->where('h.status', 'final')
            ->selectRaw("COUNT(DISTINCT h.game_id) AS games, COALESCE(SUM(CASE WHEN h.kind IN ('menang','seri') AND hs.played_by = hs.member_id THEN 1 ELSE 0 END),0) AS hands,
                COALESCE(SUM(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN 1 ELSE 0 END),0) AS wins, COALESCE(SUM(hs.points),0) AS points,
                COALESCE(MAX(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN h.faan END),0) AS best")->first();
        $play = DB::table('game_seats')->where('member_id', $m->id)
            ->selectRaw('COUNT(*) AS n, COALESCE(SUM(TIMESTAMPDIFF(SECOND, joined_at, COALESCE(left_at, UTC_TIMESTAMP(3)))),0) AS total, COALESCE(MAX(TIMESTAMPDIFF(SECOND, joined_at, COALESCE(left_at, UTC_TIMESTAMP(3)))),0) AS longest')->first();
        $top = DB::table('hands as h')->join('hand_scores as hs', fn ($j) => $j->on('hs.hand_id', '=', 'h.id')->where('hs.won', true))
            ->where('hs.played_by', $m->id)->where('h.status', 'final')->where('h.kind', 'menang')->orderByDesc('h.faan')->limit(3)->get(['h.faan', 'h.detail', 'h.occurred_at']);
        $mine = fn (array $rows): ?array => collect($rows)->firstWhere('member_id', (int) $m->id);

        return [
            'nickname' => $m->nickname, 'avatar' => $m->avatar, 'since' => $m->created_at, 'life' => $life,
            'awards' => DB::table('season_awards')->where('member_id', $m->id)->orderByDesc('season')->get(['season', 'place', 'prize'])->all(),
            'live' => $this->liveInfo(), 'history' => $games->all(), 'history_total' => $historyTotal, 'history_page' => $page,
            'form' => $games->take(5)->map(fn (object $g): string => (int) $g->wins > 0 ? 'M' : 'K')->all(),
            'win_rate' => (int) $life->hands > 0 ? (int) round($life->wins / $life->hands * 100) : 0,
            // Ubin tangan hanya ada bila hand dicatat lewat pilih ubin; lewat pilih kombinasi tiles = null.
            'best_hands' => $top->map(function (object $h): array {
                $detail = (array) json_decode((string) $h->detail, true);
                $tiles = $detail['tiles'] ?? null;

                return ['faan' => $h->faan, 'at' => $h->occurred_at, 'lines' => array_column((array) ($detail['lines'] ?? []), 'name'),
                    'tiles' => is_array($tiles) && $tiles !== [] ? array_values(array_map('strval', $tiles)) : null];
            })->all(),
            'play' => ['sessions' => (int) $play->n, 'total_min' => (int) round($play->total / 60), 'longest_min' => (int) round($play->longest / 60)],
            'week' => $mine($week), 'season' => $mine($seas), 'season_key' => $season['season'],
        ];
    }

    // ---------- cek pola main ----------

    /**
     * @return array<string, mixed>
     */
    public function patternChecks(): array
    {
        $min = (int) $this->settings->get('check_min_hands', 40);
        $pct = (int) $this->settings->get('check_win_pct', 45);
        $from = now()->subDays(30);
        $rows = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->join('members as m', 'm.id', '=', 'hs.played_by')
            ->where('h.status', '!=', 'batal')->whereIn('h.kind', ['menang', 'seri'])->where('h.occurred_at', '>=', $from)
            ->groupBy('hs.played_by', 'm.nickname')->havingRaw('COUNT(*) >= ? AND SUM(hs.won) * 100.0 / COUNT(*) >= ?', [$min, $pct])
            ->selectRaw('hs.played_by AS member_id, m.nickname, COUNT(*) AS hands, SUM(hs.won) AS wins')->get();
        $out = [];
        foreach ($rows as $r) {
            $partners = DB::table('hand_scores as a')->join('hand_scores as b', fn ($j) => $j->on('b.hand_id', '=', 'a.hand_id')->whereColumn('b.played_by', '!=', 'a.played_by'))
                ->join('members as m', 'm.id', '=', 'b.played_by')->join('hands as h', 'h.id', '=', 'a.hand_id')->where('a.played_by', $r->member_id)->where('h.occurred_at', '>=', $from)
                ->groupBy('b.played_by', 'm.nickname')->orderByRaw('COUNT(*) DESC')->limit(3)->pluck('m.nickname')->all();
            $decided = DB::table('checks')->where('kind', 'pola')->where('member_id', $r->member_id)->where('created_at', '>=', $from)->orderByDesc('id')->first();
            $out[] = ['member_id' => (int) $r->member_id, 'nickname' => $r->nickname, 'hands' => (int) $r->hands, 'wins' => (int) $r->wins,
                'rate' => (int) round($r->wins / $r->hands * 100), 'partners' => $partners, 'decision' => $decided->status ?? 'baru', 'check_id' => $decided->id ?? null];
        }

        return ['rows' => $out, 'rule' => ['min_hands' => $min, 'win_pct' => $pct]];
    }

    /**
     * @return array<string, mixed>
     */
    public function checks(): array
    {
        $pending = DB::table('hands as h')->join('games as g', 'g.id', '=', 'h.game_id')->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')->leftJoin('members as m', 'm.id', '=', 'h.recorded_by_member')
            ->where('h.status', 'tunda')->orderByDesc('h.id')
            ->get(['h.id', 'h.game_id', 'h.number', 'h.faan', 'h.occurred_at', 'h.detail', 't.name as table_name', 'm.nickname as recorder'])
            ->map(function (object $p): array {
                $d = (array) json_decode((string) $p->detail, true);

                return (array) $p + ['lines' => array_map(fn (array $l): string => "{$l['name']} {$l['points']}", (array) ($d['lines'] ?? [])), 'tiles' => $d['tiles'] ?? null];
            })->all();
        $excluded = DB::table('rank_exclusions as r')->join('members as m', 'm.id', '=', 'r.member_id')->leftJoin('staff as st', 'st.id', '=', 'r.staff_id')
            ->orderByDesc('r.occurred_at')->limit(20)->get(['r.*', 'm.nickname', 'st.name as staff_name'])->all();

        return $this->patternChecks() + ['pending' => $pending, 'excluded' => $excluded];
    }

    public function decidePattern(int $memberId, string $decision, string $reason, int $staffId): void
    {
        $nick = DB::table('members')->where('id', $memberId)->value('nickname') ?? throw DomainFail::notFound('Member tidak ditemukan.');
        DB::transaction(function () use ($memberId, $decision, $reason, $staffId, $nick): void {
            DB::table('checks')->insert(['kind' => 'pola', 'member_id' => $memberId, 'detail' => mb_substr($reason, 0, 1000), 'status' => $decision,
                'created_at' => now(), 'decided_by' => $staffId, 'decided_at' => now()]);
            if ($decision === 'keluarkan') {
                DB::table('rank_exclusions')->updateOrInsert(['member_id' => $memberId, 'season' => Season::key(now())],
                    ['reason' => mb_substr($reason !== '' ? $reason : 'Pola main dicek pemilik', 0, 255), 'staff_id' => $staffId, 'occurred_at' => now()]);
            }
            $this->audit->record($decision === 'keluarkan' ? 'keluarkan_peringkat' : 'abaikan_pola', "{$nick}: {$reason}", $staffId);
        });
    }

    public function removeExclusion(int $memberId, string $season, int $staffId): void
    {
        DB::table('rank_exclusions')->where('member_id', $memberId)->where('season', $season)->delete();
        $this->audit->record('kembalikan_peringkat', "{$memberId} {$season}", $staffId);
    }

    /**
     * Tetapkan tiga juara musim yang sudah selesai (minimal sekian game). Hadiah berupa barang, bukan uang.
     */
    public function award(string $key, int $staffId): void
    {
        $range = Season::range($key) ?? throw new DomainFail('Musim tidak dikenal.', 422, 'validasi');
        if ($range[1]->isFuture()) {
            throw DomainFail::conflict('Musim ini belum selesai.');
        }
        DB::transaction(function () use ($key, $range, $staffId): void {
            if (DB::table('season_awards')->where('season', $key)->lockForUpdate()->exists()) {
                throw DomainFail::conflict('Juara musim ini sudah ditetapkan.');
            }
            $min = (int) $this->settings->get('min_games_season', 10);
            $eligible = array_slice(array_values(array_filter($this->standings($range[0], $range[1]), fn (array $r): bool => $r['games'] >= $min)), 0, 3);
            if ($eligible === []) {
                throw DomainFail::conflict("Belum ada pemain dengan minimal {$min} game.");
            }
            $prizes = [(string) $this->settings->get('prize_1', ''), (string) $this->settings->get('prize_2', ''), (string) $this->settings->get('prize_3', '')];
            foreach ($eligible as $i => $r) {
                DB::table('season_awards')->insert(['season' => $key, 'place' => $i + 1, 'member_id' => $r['member_id'], 'points' => $r['points'],
                    'rounds' => $r['games'], 'prize' => $prizes[$i], 'awarded_at' => now(), 'staff_id' => $staffId]);
            }
            $this->audit->record('tetapkan_juara', $key, $staffId);
        });
    }
}
