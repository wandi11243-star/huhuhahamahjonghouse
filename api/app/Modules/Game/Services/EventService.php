<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsEditor;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Acara: turnamen dan main bareng komunitas. Pendaftaran, undian meja per ronde, dan klasemen. Hadiah bukan uang.
 */
class EventService
{
    public function __construct(private readonly GameService $games, private readonly AuditLogger $audit, private readonly SettingsService $settings) {}

    // ---------- publik ----------

    /**
     * @return list<array<string, mixed>>
     */
    public function publicList(): array
    {
        return DB::table('events as e')->where('e.status', '!=', 'draf')->orderByDesc('e.starts_at')->limit(20)
            ->selectRaw("e.id, e.kind, e.name, e.starts_at, e.status, e.max_players, e.prize,
                (SELECT COUNT(*) FROM event_players p WHERE p.event_id = e.id AND p.status != 'batal') AS players")
            ->get()->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function publicShow(int $id, ?int $viewer): array
    {
        $e = DB::table('events')->where('id', $id)->where('status', '!=', 'draf')->first() ?? throw DomainFail::notFound('Acara tidak ditemukan.');
        $v = $this->view($e, false);
        $me = null;
        foreach ($v['players'] as $p) {
            if ($viewer !== null && (int) $p['member_id'] === $viewer) {
                $me = $p['status'];
            }
        }

        return $v + ['me' => $me, 'logged_in' => $viewer !== null];
    }

    public function signup(int $id, int $memberId): void
    {
        DB::transaction(function () use ($id, $memberId): void {
            $e = DB::table('events')->where('id', $id)->lockForUpdate()->first();
            if ($e === null || $e->status !== 'daftar' || ! $e->public_signup) {
                throw DomainFail::conflict('Pendaftaran acara ini tidak dibuka.');
            }
            $already = DB::table('event_players')->where('event_id', $id)->where('member_id', $memberId)->where('status', '!=', 'batal')->exists();
            if (! $already && DB::table('event_players')->where('event_id', $id)->where('status', '!=', 'batal')->count() >= (int) $e->max_players) {
                throw DomainFail::conflict('Kuota pemain sudah penuh.');
            }
            DB::table('event_players')->updateOrInsert(['event_id' => $id, 'member_id' => $memberId], ['status' => $already ? DB::raw('status') : 'daftar', 'created_at' => now()]);
        });
    }

    public function cancelSignup(int $id, int $memberId): void
    {
        DB::table('event_players')->where('event_id', $id)->where('member_id', $memberId)->where('status', 'daftar')->update(['status' => 'batal']);
    }

    // ---------- staf ----------

    /**
     * @return list<array<string, mixed>>
     */
    public function staffList(): array
    {
        return DB::table('events as e')->orderByDesc('e.starts_at')
            ->selectRaw("e.*, (SELECT COUNT(*) FROM event_players p WHERE p.event_id = e.id AND p.status != 'batal') AS players,
                (SELECT COUNT(*) FROM event_rounds r WHERE r.event_id = e.id) AS rounds_done")
            ->get()->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function staffShow(int $id): array
    {
        return $this->view($this->find($id), true);
    }

    /**
     * @param  array{id?: int|null, kind?: string|null, name: string, date: string, time: string, ruleset?: string|null, rounds?: int|null, hands_per_round?: int|null, max_players?: int|null, table_ids?: list<int>|null, prize?: string|null, public_signup?: bool|null, note?: string|null}  $x
     */
    public function save(array $x, int $staffId): int
    {
        if (SettingsEditor::prizeIsMoney($x['prize'] ?? '')) {
            throw new DomainFail('Hadiah acara tidak boleh berupa uang, voucher, saldo, atau nilai rupiah.', 422, 'validasi');
        }
        $rule = RuleBook::exists((string) ($x['ruleset'] ?? '')) ? (string) $x['ruleset'] : 'orama108';
        $was = empty($x['id']) ? null : DB::table('events')->where('id', $x['id'])->value('ruleset');
        if ($rule !== $was && ! $this->settings->ruleOn($rule)) {
            throw new DomainFail('Aturan ini sedang dimatikan di Pengaturan.', 422, 'validasi');
        }
        $row = [
            'kind' => ($x['kind'] ?? '') === 'komunitas' ? 'komunitas' : 'turnamen', 'name' => trim($x['name']),
            'starts_at' => CarbonImmutable::parse("{$x['date']} {$x['time']}:00", 'Asia/Jakarta')->utc(),
            'ruleset' => $rule,
            'rounds' => max(1, min(10, (int) ($x['rounds'] ?? 3))), 'hands_per_round' => max(1, min(16, (int) ($x['hands_per_round'] ?? 8))),
            'max_players' => max(4, (int) ($x['max_players'] ?? 16)), 'table_ids' => json_encode(array_values(array_unique(array_filter(array_map('intval', $x['table_ids'] ?? [])))), JSON_THROW_ON_ERROR),
            'prize' => (string) ($x['prize'] ?? ''), 'public_signup' => ($x['public_signup'] ?? true) !== false, 'note' => (string) ($x['note'] ?? ''),
        ];
        if (! empty($x['id'])) {
            $this->find((int) $x['id']);
            DB::table('events')->where('id', $x['id'])->update($row);
            $id = (int) $x['id'];
        } else {
            $id = DB::table('events')->insertGetId($row + ['created_at' => now()]);
        }
        $this->audit->record('simpan_acara', $row['name'], $staffId);

        return $id;
    }

    /**
     * @return array<string, mixed>
     */
    public function setPlayer(int $id, int $memberId, string $status): array
    {
        $e = $this->find($id);
        if (! DB::table('members')->where('id', $memberId)->exists()) {
            throw DomainFail::notFound('Member tidak ditemukan.');
        }
        DB::table('event_players')->updateOrInsert(['event_id' => $id, 'member_id' => $memberId], ['status' => $status, 'created_at' => now()]);

        return $this->view($e, true);
    }

    /**
     * @return array<string, mixed>
     */
    public function setStatus(int $id, string $status, int $staffId): array
    {
        $e = $this->find($id);
        if ($status === 'selesai' && DB::table('games')->where('event_id', $id)->where('status', 'main')->exists()) {
            throw DomainFail::conflict('Masih ada meja yang main. Selesaikan dulu.');
        }
        DB::table('events')->where('id', $id)->update(['status' => $status]);
        $this->audit->record('status_acara', "{$e->name}: {$status}", $staffId);

        return $this->view($this->find($id), true);
    }

    /**
     * Undi meja untuk ronde berikutnya: acak, hindari bertemu lawan yang sama sebisanya.
     *
     * @return array<string, mixed>
     */
    public function drawRound(int $id, int $staffId): array
    {
        DB::transaction(function () use ($id, $staffId): void {
            $e = DB::table('events')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Acara tidak ditemukan.');
            if (DB::table('games')->where('event_id', $id)->where('status', 'main')->exists()) {
                throw DomainFail::conflict('Ronde sebelumnya belum selesai di semua meja.');
            }
            $done = DB::table('event_rounds')->where('event_id', $id)->count();
            if ($done >= (int) $e->rounds) {
                throw DomainFail::conflict('Semua ronde sudah dimainkan.');
            }
            $players = DB::table('event_players')->where('event_id', $id)->where('status', 'hadir')->pluck('member_id')->map(fn ($v): int => (int) $v)->all();
            $tables = array_map('intval', (array) json_decode((string) $e->table_ids, true));
            $n = count($players);
            if ($n < 4) {
                throw DomainFail::conflict('Butuh minimal 4 pemain yang hadir.');
            }
            if ($n % 4 !== 0) {
                throw DomainFail::conflict("Pemain hadir {$n}. Harus kelipatan 4 supaya semua meja penuh.");
            }
            if (count($tables) < intdiv($n, 4)) {
                throw DomainFail::conflict('Butuh '.intdiv($n, 4).' meja, baru dipilih '.count($tables).'.');
            }
            foreach (array_slice($tables, 0, intdiv($n, 4)) as $t) {
                if (DB::table('games')->where('table_id', $t)->where('status', 'main')->exists()) {
                    throw DomainFail::conflict('Ada meja acara yang masih dipakai game lain.');
                }
            }

            $order = $this->bestOrder($players, $this->met($id));
            $number = $done + 1;
            DB::table('event_rounds')->insert(['event_id' => $id, 'number' => $number, 'started_at' => now()]);
            foreach (array_chunk($order, 4) as $g => $four) {
                $game = $this->games->start($tables[$g], null, ['event_id' => $id, 'event_round' => $number, 'ruleset' => $e->ruleset]);
                DB::table('games')->where('id', $game->id)->update(['first_dealer' => random_int(0, 3)]);
                foreach ($four as $seat => $memberId) {
                    $this->games->sit($game, $memberId, $seat);
                }
                $this->games->log($game->id, "Undian {$e->name} ronde {$number}", null, $staffId);
            }
            DB::table('events')->where('id', $id)->update(['status' => 'main']);
            $this->audit->record('undi_ronde', "{$e->name} ronde {$number}", $staffId);
        });

        return $this->staffShow($id);
    }

    /**
     * @return array<string, mixed>
     */
    public function finishRound(int $id, int $staffId): array
    {
        $this->find($id);
        foreach (DB::table('games')->where('event_id', $id)->where('status', 'main')->pluck('id') as $gameId) {
            $this->games->end((int) $gameId, ['staff' => $staffId]);
        }
        DB::table('event_rounds')->where('event_id', $id)->where('status', 'main')->update(['status' => 'selesai']);

        return $this->staffShow($id);
    }

    // ---------- pembantu ----------

    private function find(int $id): object
    {
        return DB::table('events')->where('id', $id)->first() ?? throw DomainFail::notFound('Acara tidak ditemukan.');
    }

    /**
     * Berapa kali dua pemain sudah bertemu di acara ini.
     *
     * @return array<string, int>
     */
    private function met(int $eventId): array
    {
        $met = [];
        $rows = DB::table('game_seats as a')->join('game_seats as b', fn ($j) => $j->on('b.game_id', '=', 'a.game_id')->whereColumn('b.member_id', '!=', 'a.member_id'))
            ->join('games as g', 'g.id', '=', 'a.game_id')->where('g.event_id', $eventId)->get(['a.member_id as x', 'b.member_id as y']);
        foreach ($rows as $r) {
            $met["{$r->x}-{$r->y}"] = ($met["{$r->x}-{$r->y}"] ?? 0) + 1;
        }

        return $met;
    }

    /**
     * @param  list<int>  $players
     * @param  array<string, int>  $met
     * @return list<int>
     */
    private function bestOrder(array $players, array $met): array
    {
        $best = $players;
        $bestScore = PHP_INT_MAX;
        for ($k = 0; $k < 200; $k++) {
            $order = $players;
            shuffle($order);
            $score = 0;
            foreach (array_chunk($order, 4) as $four) {
                foreach ($four as $i => $a) {
                    foreach ($four as $j => $b) {
                        if ($i !== $j) {
                            $score += $met["{$a}-{$b}"] ?? 0;
                        }
                    }
                }
            }
            if ($score < $bestScore) {
                $best = $order;
                $bestScore = $score;
            }
            if ($score === 0) {
                break;
            }
        }

        return $best;
    }

    /**
     * @return array<string, mixed>
     */
    private function view(object $e, bool $staff): array
    {
        $players = DB::table('event_players as ep')->join('members as m', 'm.id', '=', 'ep.member_id')->where('ep.event_id', $e->id)->orderBy('ep.created_at')
            ->get(['ep.*', 'm.nickname', 'm.avatar', ...($staff ? ['m.phone'] : [])])->map(fn (object $r): array => (array) $r)->all();
        $rounds = DB::table('event_rounds')->where('event_id', $e->id)->orderBy('number')->get();
        $games = DB::table('games as g')->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')->where('g.event_id', $e->id)->orderBy('g.event_round')->orderBy('g.id')
            ->get(['g.id', 'g.status', 'g.event_round', 'g.table_id', 't.name as table_name']);
        $tables = [];
        foreach ($games as $g) {
            $seats = DB::table('game_seats as gs')->leftJoin('members as m', 'm.id', '=', 'gs.member_id')
                ->whereIn('gs.id', DB::table('game_seats')->where('game_id', $g->id)->groupBy('seat')->selectRaw('MAX(id)'))->orderBy('gs.seat')->get(['gs.seat', 'm.nickname', 'gs.member_id']);
            $pts = DB::table('hand_scores as hs')->join('hands as h', 'h.id', '=', 'hs.hand_id')->where('h.game_id', $g->id)->where('h.status', '!=', 'batal')
                ->groupBy('hs.seat')->selectRaw('hs.seat, SUM(hs.points) AS points')->pluck('points', 'seat');
            $tables[] = (array) $g + [
                'hands' => DB::table('hands')->where('game_id', $g->id)->where('status', '!=', 'batal')->whereIn('kind', ['menang', 'seri'])->count(),
                'seats' => $seats->map(fn (object $s): array => (array) $s + ['points' => (int) ($pts[$s->seat] ?? 0)])->all(),
            ];
        }
        $standing = DB::table('hand_scores as hs')->join('hands as h', fn ($j) => $j->on('h.id', '=', 'hs.hand_id')->where('h.status', '!=', 'batal'))
            ->join('games as g', 'g.id', '=', 'h.game_id')->join('members as m', 'm.id', '=', 'hs.member_id')->where('g.event_id', $e->id)
            ->groupBy('m.id', 'm.nickname', 'm.avatar')->orderByDesc('points')->orderByDesc('wins')->orderByDesc('best')
            ->selectRaw('m.id AS member_id, m.nickname, m.avatar, SUM(hs.points) AS points, SUM(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN 1 ELSE 0 END) AS wins, COALESCE(MAX(CASE WHEN hs.won = 1 AND hs.played_by = hs.member_id THEN h.faan END), 0) AS best, COUNT(DISTINCT h.game_id) AS games')
            ->get()->values()->map(fn (object $r, int $i): array => [
                'member_id' => (int) $r->member_id, 'nickname' => $r->nickname, 'avatar' => $r->avatar, 'points' => (int) $r->points,
                'wins' => (int) $r->wins, 'best' => (int) $r->best, 'games' => (int) $r->games, 'rank' => $i + 1,
            ])->all();
        $active = array_filter($players, fn (array $p): bool => $p['status'] !== 'batal');

        return array_merge((array) $e, [
            'table_ids' => json_decode((string) $e->table_ids, true) ?: [], 'rule' => RuleBook::get((string) $e->ruleset)['name'], 'round_count' => (int) $e->rounds,
            'players' => $players, 'standing' => $standing,
            'rounds' => $rounds->map(fn (object $r): array => (array) $r + ['tables' => array_values(array_filter($tables, fn (array $t): bool => (int) $t['event_round'] === (int) $r->number))])->all(),
            'counts' => ['daftar' => count($active), 'hadir' => count(array_filter($players, fn (array $p): bool => $p['status'] === 'hadir'))],
        ]);
    }
}
