<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use App\Support\BusinessDay;
use App\Support\PageInput;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Jalannya game: duduk di meja, catat hand, kong, penalti, koreksi staf, dan selesai.
 * Skor hanya untuk peringkat. Tidak ada uang, saldo, atau poin belanja yang bergantung pada menang.
 */
class GameService
{
    public function __construct(
        private readonly GameState $state,
        private readonly HandComputer $computer,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    // ---------- pencarian ----------

    public function tableByCode(string $code): object
    {
        $t = DB::table('venue_tables as t')->join('table_types as ty', 'ty.id', '=', 't.type_id')
            ->where('t.code', $code)->where('t.active', true)->first(['t.*', 'ty.name as type_name']);

        return $t ?? throw DomainFail::notFound('Kode meja tidak dikenal. Scan ulang QR di meja.');
    }

    public function liveGame(int $tableId): ?object
    {
        return DB::table('games')->where('table_id', $tableId)->where('status', 'main')->first();
    }

    public function game(int $id): object
    {
        return DB::table('games')->where('id', $id)->first() ?? throw DomainFail::notFound('Game tidak ditemukan.');
    }

    public function runningSession(int $tableId): ?object
    {
        return DB::table('table_sessions')->where('table_id', $tableId)->whereNull('ended_at')->first();
    }

    /**
     * Layar meja untuk pemain (boleh dilihat tanpa masuk, tanpa data pribadi).
     *
     * @return array<string, mixed>
     */
    public function tablePage(string $code, ?int $viewer): array
    {
        $t = $this->tableByCode($code);
        $session = $this->runningSession($t->id);
        $game = $this->liveGame($t->id);
        $view = $game !== null ? $this->state->view($game->id, $viewer) : null;
        $me = $viewer !== null ? DB::table('members')->where('id', $viewer)->where('blocked', false)->first(['id', 'nickname', 'avatar']) : null;

        return [
            'table' => ['id' => $t->id, 'name' => $t->name, 'code' => $t->code, 'type' => $t->type_name],
            'running' => $session !== null, 'started_at' => $session->started_at ?? null,
            'game' => $view, 'me' => $me, 'seated' => $view !== null && in_array(true, array_column($view['seats'], 'you'), true),
            'guest_order' => $this->settings->guestCanOrder(), 'orders_held' => $this->settings->held('pesanan'),
            'calls' => DB::table('table_calls')->where('table_id', $t->id)->whereNull('done_at')->get(['kind', 'occurred_at'])->all(),
            'rules' => array_values(array_map(fn (array $r): array => ['key' => $r['key'], 'name' => $r['name'], 'short' => $r['short']], array_filter(RuleBook::all(), fn (array $r): bool => $this->settings->ruleOn($r['key']) || $r['key'] === ($game->ruleset ?? null)))),
            'venue' => $this->settings->get('venue_name', ''),
        ];
    }

    // ---------- membuat dan menutup game ----------

    /**
     * @param  array{event_id?: int|null, event_round?: int|null, ruleset?: string|null}  $extra
     */
    public function start(int $tableId, ?int $sessionId, array $extra = []): object
    {
        $id = DB::table('games')->insertGetId([
            'table_id' => $tableId, 'session_id' => $sessionId, 'event_id' => $extra['event_id'] ?? null, 'event_round' => $extra['event_round'] ?? null,
            'ruleset' => $extra['ruleset'] ?? (string) $this->settings->get('game_ruleset', 'orama108'), 'first_dealer' => 0, 'started_at' => now(),
        ]);

        return $this->game($id);
    }

    /**
     * Staf membuat game di meja yang sedang dibuka (atau mengambil game yang berjalan).
     *
     * @return array<string, mixed>
     */
    public function openForTable(int $tableId, int $staffId): array
    {
        $game = $this->liveGame($tableId);
        if ($game === null) {
            $session = $this->runningSession($tableId) ?? throw DomainFail::conflict('Buka meja dulu.');
            $game = $this->start($tableId, $session->id);
            $this->log($game->id, 'Game dibuat staf', null, $staffId);
        }

        return $this->state->view($game->id, null, true);
    }

    /**
     * Selesai: kursi dikosongkan dan pemain member mendapat poin datang, jam, dan game (bukan karena menang).
     *
     * @param  array{member?: int|null, staff?: int|null}  $by
     */
    public function end(int $gameId, array $by = [], ?CarbonImmutable $endedAt = null): void
    {
        DB::transaction(function () use ($gameId, $by, $endedAt): void {
            $game = DB::table('games')->where('id', $gameId)->lockForUpdate()->first();
            if ($game === null || $game->status !== 'main') {
                return;
            }
            $at = $endedAt ?? CarbonImmutable::now();
            DB::table('games')->where('id', $gameId)->update(['status' => 'selesai', 'ended_at' => $at]);
            $seats = DB::table('game_seats')->where('game_id', $gameId)->whereNull('left_at')->get();
            DB::table('game_seats')->where('game_id', $gameId)->whereNull('left_at')->update(['left_at' => $at]);
            $this->log($gameId, 'Game selesai', $by['member'] ?? null, $by['staff'] ?? null);

            $s = $this->settings->all();
            $day = BusinessDay::of($at, (int) $s['day_cutoff']);
            [$from] = BusinessDay::range($day, (int) $s['day_cutoff']);
            foreach ($seats->whereNotNull('member_id') as $x) {
                $minutes = (int) floor((strtotime((string) $at) - strtotime((string) $x->joined_at)) / 60);
                $moves = [];
                if ((int) $s['points_visit'] > 0 && ! DB::table('loyalty_moves')->where('member_id', $x->member_id)->where('kind', 'datang')->where('occurred_at', '>=', $from)->exists()) {
                    $moves[] = ['datang', (int) $s['points_visit'], "Datang main {$day}"];
                }
                if ((int) $s['points_per_hour'] > 0 && $minutes >= 60) {
                    $moves[] = ['jam', intdiv($minutes, 60) * (int) $s['points_per_hour'], intdiv($minutes, 60).' jam main'];
                }
                if ((int) $s['points_per_game'] > 0) {
                    $moves[] = ['game', (int) $s['points_per_game'], "Game #{$gameId}"];
                }
                foreach ($moves as [$kind, $points, $note]) {
                    DB::table('loyalty_moves')->insert(['member_id' => $x->member_id, 'kind' => $kind, 'points' => $points, 'note' => $note, 'occurred_at' => $at]);
                }
            }
        });
    }

    // ---------- kursi ----------

    /**
     * Mendudukkan member (pindah dari kursi lain bila perlu). Hasil: nomor kursi 0..3.
     */
    public function sit(object $game, int $memberId, ?int $wanted): int
    {
        return DB::transaction(function () use ($game, $memberId, $wanted): int {
            DB::table('games')->where('id', $game->id)->lockForUpdate()->first();
            $mine = DB::table('game_seats')->where('member_id', $memberId)->whereNull('left_at')->first();
            if ($mine !== null && (int) $mine->game_id === (int) $game->id && ($wanted === null || $wanted === (int) $mine->seat)) {
                return (int) $mine->seat;
            }
            $taken = array_map(fn (object $x): int => (int) $x->seat, $this->state->liveSeats($game->id));
            $free = collect([0, 1, 2, 3])->first(fn (int $n): bool => ! in_array($n, $taken, true) || ($mine !== null && (int) $mine->game_id === (int) $game->id && $n === (int) $mine->seat));
            $seat = $wanted ?? $free;
            if ($seat === null || $seat < 0 || $seat > 3) {
                throw DomainFail::conflict('Meja ini sudah penuh 4 pemain.');
            }
            $occupant = DB::table('game_seats')->where('game_id', $game->id)->where('seat', $seat)->whereNull('left_at')->first();
            if ($occupant !== null && $occupant->member_id !== null && (int) $occupant->member_id !== $memberId) {
                throw DomainFail::conflict('Kursi ini sudah ditempati member lain.');
            }
            if ($mine !== null) {
                DB::table('game_seats')->where('id', $mine->id)->update(['left_at' => now()]);
            }
            if ($occupant !== null && $occupant->member_id === null) {
                DB::table('game_seats')->where('id', $occupant->id)->update(['left_at' => now()]);
            }
            $this->occupy((int) $game->id, $seat, $memberId, null);

            return $seat;
        });
    }

    /**
     * Mengisi kursi kosong. Poin ikut kursi: bila kursi ini pernah diduduki orang lain di game yang sama, seluruh poinnya
     * (plus atau minus) pindah ke pengisi baru. Tamu tidak masuk peringkat, jadi poinnya tidak dihitung untuk siapa pun.
     */
    private function occupy(int $gameId, int $seat, ?int $memberId, ?string $guest): void
    {
        $last = DB::table('game_seats')->where('game_id', $gameId)->where('seat', $seat)->orderByDesc('id')->first();
        DB::table('game_seats')->insert(['game_id' => $gameId, 'seat' => $seat, 'member_id' => $memberId, 'guest_name' => $guest, 'joined_at' => now()]);
        if ($last === null || ($last->member_id !== null && (int) $last->member_id === $memberId)) {
            return;
        }

        // Hand yang dihapus ikut dipindah, supaya tetap benar kalau nanti dipulihkan.
        $hands = DB::table('hands')->where('game_id', $gameId)->get(['id', 'status', 'scores']);
        if ($hands->isEmpty()) {
            return;
        }
        $has = DB::table('hand_scores')->where('seat', $seat)->whereIn('hand_id', $hands->pluck('id'))->pluck('hand_id')->flip();
        DB::table('hand_scores')->where('seat', $seat)->whereIn('hand_id', $has->keys())->update(['member_id' => $memberId]);
        $new = [];
        $total = 0;
        foreach ($hands as $h) {
            $points = (int) (((array) json_decode((string) $h->scores, true))[$seat] ?? 0);
            $total += $h->status === 'batal' ? 0 : $points;
            if ($memberId !== null && $points !== 0 && ! $has->has($h->id)) {
                $new[] = ['hand_id' => $h->id, 'member_id' => $memberId, 'played_by' => null, 'seat' => $seat, 'points' => $points, 'won' => false];
            }
        }
        if ($new !== []) {
            DB::table('hand_scores')->insert($new);
        }
        if ($total !== 0) {
            $from = $last->member_id !== null ? $this->nick((int) $last->member_id) : (string) $last->guest_name;
            $to = $memberId !== null ? $this->nick($memberId) : (string) $guest;
            $this->log($gameId, 'Poin kursi '.($seat + 1).' ('.($total > 0 ? '+' : '')."{$total}) pindah dari {$from} ke {$to}", $memberId);
        }
    }

    public function join(string $code, int $memberId, ?int $seat): int
    {
        $t = $this->tableByCode($code);
        $game = $this->liveGame($t->id);
        if ($game === null) {
            $session = $this->runningSession($t->id) ?? throw DomainFail::conflict("{$t->name} belum dibuka. Minta kasir membuka meja dulu.");
            $game = $this->start($t->id, $session->id);
        }
        $n = $this->sit($game, $memberId, $seat);
        $this->log($game->id, $this->nick($memberId).' duduk di kursi '.($n + 1), $memberId);

        return $n;
    }

    /**
     * Game yang sedang dimainkan di meja itu, hanya bila member duduk di sana.
     *
     * @return array{0: object, 1: object}
     */
    public function seatedGame(string $code, int $memberId): array
    {
        $t = $this->tableByCode($code);
        $game = $this->liveGame($t->id) ?? throw DomainFail::conflict('Belum ada game di meja ini.');
        if (! DB::table('game_seats')->where('game_id', $game->id)->where('member_id', $memberId)->whereNull('left_at')->exists()) {
            throw DomainFail::forbidden('Duduk di meja ini dulu (scan QR kursi) untuk mencatat.');
        }

        return [$t, $game];
    }

    public function addGuest(string $code, int $memberId, int $seat, string $name): void
    {
        [, $game] = $this->seatedGame($code, $memberId);
        DB::transaction(function () use ($game, $seat, $name, $memberId): void {
            DB::table('games')->where('id', $game->id)->lockForUpdate()->first();
            $occ = DB::table('game_seats')->where('game_id', $game->id)->where('seat', $seat)->whereNull('left_at')->first();
            if ($occ !== null && $occ->member_id !== null) {
                throw DomainFail::conflict('Kursi ini ditempati member.');
            }
            if ($occ !== null) {
                DB::table('game_seats')->where('id', $occ->id)->update(['left_at' => now()]);
            }
            $this->occupy((int) $game->id, $seat, null, $name);
            $this->log($game->id, $this->nick($memberId)." menambah tamu {$name} di kursi ".($seat + 1), $memberId);
        });
    }

    public function leave(int $memberId): void
    {
        $seat = DB::table('game_seats')->where('member_id', $memberId)->whereNull('left_at')->first();
        if ($seat !== null) {
            DB::table('game_seats')->where('id', $seat->id)->update(['left_at' => now()]);
            $this->log($seat->game_id, $this->nick($memberId).' meninggalkan meja', $memberId);
        }
    }

    /**
     * Siapa pun yang duduk di meja bisa mengeluarkan pemain atau tamu lain, termasuk dealer. Namanya tercatat di riwayat game.
     * Skor kursi tetap ada dan dilanjutkan oleh yang mengisi kursi itu berikutnya.
     */
    public function kick(string $code, int $memberId, int $seat): void
    {
        [, $live] = $this->seatedGame($code, $memberId);
        DB::transaction(function () use ($live, $memberId, $seat): void {
            $game = DB::table('games')->where('id', $live->id)->lockForUpdate()->first();
            if ($game === null || $game->status !== 'main') {
                throw DomainFail::conflict('Game ini sudah selesai.');
            }
            if ($game->event_id !== null) {
                throw DomainFail::conflict('Ini meja acara. Minta staf untuk mengganti pemain.');
            }
            $seats = DB::table('game_seats')->where('game_id', $game->id)->whereNull('left_at')->get()->keyBy('seat');
            // Diperiksa lagi di dalam kunci: yang baru saja dikeluarkan tidak bisa membalas dari layar lama.
            if (! $seats->contains(fn (object $s): bool => $s->member_id !== null && (int) $s->member_id === $memberId)) {
                throw DomainFail::forbidden('Kamu sudah tidak duduk di meja ini.');
            }
            $target = $seats->get($seat) ?? throw DomainFail::conflict('Kursi itu sudah kosong.');
            if ($target->member_id !== null && (int) $target->member_id === $memberId) {
                throw DomainFail::conflict('Untuk kursi sendiri, pakai Tinggalkan kursi.');
            }
            DB::table('game_seats')->where('id', $target->id)->update(['left_at' => now()]);
            $name = $target->member_id !== null ? $this->nick((int) $target->member_id) : (string) $target->guest_name;
            $this->log((int) $game->id, $this->nick($memberId)." mengeluarkan {$name} dari kursi ".($seat + 1), $memberId);
        });
    }

    /**
     * Staf mengisi atau mengosongkan satu kursi.
     *
     * @return array<string, mixed>
     */
    public function staffSeat(int $gameId, int $seat, ?int $memberId, ?string $guest, int $staffId): array
    {
        $game = $this->game($gameId);
        if ($game->status !== 'main') {
            throw DomainFail::conflict('Game ini sudah selesai.');
        }
        if ($memberId !== null) {
            if (! DB::table('members')->where('id', $memberId)->where('blocked', false)->exists()) {
                throw DomainFail::notFound('Member tidak ditemukan.');
            }
            $this->sit($game, $memberId, $seat);
            $this->log($gameId, 'Staf mendudukkan '.$this->nick($memberId).' di kursi '.($seat + 1), null, $staffId);
        } else {
            DB::transaction(function () use ($game, $seat, $guest, $staffId): void {
                DB::table('games')->where('id', $game->id)->lockForUpdate()->first();
                DB::table('game_seats')->where('game_id', $game->id)->where('seat', $seat)->whereNull('left_at')->update(['left_at' => now()]);
                if ($guest !== null && $guest !== '') {
                    $this->occupy((int) $game->id, $seat, null, mb_substr($guest, 0, 20));
                }
                $this->log($game->id, ($guest ?? '') !== '' ? 'Staf mengisi kursi '.($seat + 1).": {$guest}" : 'Staf mengosongkan kursi '.($seat + 1), null, $staffId);
            });
        }

        return $this->state->view($gameId, null, true);
    }

    /**
     * @param  array{member?: int|null, staff?: int|null}  $by
     */
    public function setup(int $gameId, ?string $ruleset, ?int $firstDealer, array $by): void
    {
        $game = $this->game($gameId);
        if (DB::table('hands')->where('game_id', $gameId)->where('status', '!=', 'batal')->exists()) {
            throw DomainFail::conflict('Dealer pertama dan aturan hanya bisa diubah sebelum hand pertama.');
        }
        if ($ruleset !== null) {
            if ($ruleset !== $game->ruleset && ! $this->settings->ruleOn($ruleset)) {
                throw new DomainFail('Aturan ini sedang dimatikan di Pengaturan.', 422, 'validasi');
            }
            DB::table('games')->where('id', $gameId)->update(['ruleset' => RuleBook::require($ruleset)]);
            $this->log($gameId, 'Aturan diganti ke '.RuleBook::get($ruleset)['name'], $by['member'] ?? null, $by['staff'] ?? null);
        }
        if ($firstDealer !== null) {
            DB::table('games')->where('id', $gameId)->update(['first_dealer' => max(0, min(3, $firstDealer))]);
            $this->log($gameId, 'Dealer pertama: kursi '.(max(0, min(3, $firstDealer)) + 1), $by['member'] ?? null, $by['staff'] ?? null);
        }
        unset($game);
    }

    // ---------- hand ----------

    /**
     * Pratinjau hitungan tanpa menyimpan.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function preview(object $game, array $input): array
    {
        $hands = DB::table('hands')->where('game_id', $game->id)->orderBy('id')->get(['kind', 'status', 'winner', 'dealer']);

        return $this->computer->compute((string) $game->ruleset, $this->state->position($game, $hands), $input);
    }

    /**
     * Mencatat satu hand. Hand besar dari member menunggu cek staf (status tunda).
     *
     * @param  array<string, mixed>  $input
     * @param  array{member?: int|null, staff?: int|null}  $by
     */
    public function record(int $gameId, array $input, array $by, bool $needTwoPlayers): int
    {
        return DB::transaction(function () use ($gameId, $input, $by, $needTwoPlayers): int {
            $game = DB::table('games')->where('id', $gameId)->lockForUpdate()->first() ?? throw DomainFail::notFound('Game tidak ditemukan.');
            if ($game->status !== 'main') {
                throw DomainFail::conflict('Game ini sudah selesai. Perbaiki hand yang ada, jangan menambah.');
            }
            $pos = $this->state->position($game, DB::table('hands')->where('game_id', $gameId)->orderBy('id')->get(['kind', 'status', 'winner', 'dealer']));
            if ($needTwoPlayers && count($this->state->liveSeats($gameId)) < 2) {
                throw DomainFail::conflict('Butuh minimal 2 pemain di meja.');
            }
            $c = $this->computer->compute((string) $game->ruleset, $pos, $input);
            $big = $c['kind'] === 'menang' && ($by['member'] ?? null) !== null && $c['faan'] >= (int) $this->settings->get('big_hand_faan', 30);
            $at = now();

            $id = DB::table('hands')->insertGetId([
                'game_id' => $gameId, 'number' => $pos['number'], 'kind' => $c['kind'], 'round_wind' => $pos['round_wind'], 'dealer' => $pos['dealer'],
                'winner' => $c['winner'] ?? null, 'from_seat' => $c['from'] ?? null, 'faan' => $c['faan'],
                'detail' => json_encode($c['detail'], JSON_THROW_ON_ERROR), 'scores' => json_encode($c['scores'], JSON_THROW_ON_ERROR),
                'status' => $big ? 'tunda' : 'final', 'recorded_by_member' => $by['member'] ?? null, 'recorded_by_staff' => $by['staff'] ?? null, 'occurred_at' => $at,
            ]);
            $this->writeScores($id, $gameId, $c);
            if ($big) {
                DB::table('checks')->insert([
                    'kind' => 'hand_besar', 'ref_id' => $id, 'member_id' => $this->seatMember($gameId, (int) ($c['winner'] ?? 0)),
                    'detail' => "{$c['faan']} poin di game #{$gameId}", 'created_at' => $at,
                ]);
            }
            if (($by['staff'] ?? null) !== null) {
                $this->log($gameId, "Staf mencatat hand #{$pos['number']}", null, $by['staff']);
            }

            return $id;
        });
    }

    /**
     * Pemain membatalkan hand terakhir yang dia catat sendiri, paling lambat 10 menit.
     */
    public function cancelOwn(int $handId, int $memberId): void
    {
        DB::transaction(function () use ($handId, $memberId): void {
            $h = DB::table('hands')->where('id', $handId)->lockForUpdate()->first();
            if ($h === null || $h->status === 'batal') {
                throw DomainFail::notFound('Hand tidak ditemukan.');
            }
            if ((int) $h->recorded_by_member !== $memberId) {
                throw DomainFail::forbidden('Hanya pencatatnya yang bisa membatalkan. Minta staf untuk koreksi.');
            }
            if (now()->diffInSeconds($h->occurred_at, true) > 600) {
                throw DomainFail::conflict('Lewat 10 menit. Minta staf untuk koreksi.');
            }
            $last = DB::table('hands')->where('game_id', $h->game_id)->where('status', '!=', 'batal')->max('id');
            if ((int) $last !== (int) $h->id) {
                throw DomainFail::conflict('Hanya hand terakhir yang bisa dibatalkan dari HP.');
            }
            DB::table('hands')->where('id', $h->id)->update(['status' => 'batal', 'edited_at' => now()]);
            DB::table('checks')->where('kind', 'hand_besar')->where('ref_id', $h->id)->update(['status' => 'abaikan']);
            $this->log($h->game_id, $this->nick($memberId)." membatalkan hand #{$h->number}", $memberId);
        });
    }

    /**
     * Staf memperbaiki hand (hitungan ulang dari masukan baru).
     *
     * @param  array<string, mixed>  $input
     */
    public function edit(int $handId, array $input, int $staffId): int
    {
        return DB::transaction(function () use ($handId, $input, $staffId): int {
            $h = DB::table('hands')->where('id', $handId)->lockForUpdate()->first() ?? throw DomainFail::notFound('Hand tidak ditemukan.');
            $game = $this->game($h->game_id);
            $c = $this->computer->compute((string) $game->ruleset, ['round_wind' => (int) $h->round_wind, 'dealer' => (int) $h->dealer], $input + ['kind' => $h->kind]);
            DB::table('hands')->where('id', $h->id)->update([
                'kind' => $c['kind'], 'winner' => $c['winner'] ?? null, 'from_seat' => $c['from'] ?? null, 'faan' => $c['faan'],
                'detail' => json_encode($c['detail'], JSON_THROW_ON_ERROR), 'scores' => json_encode($c['scores'], JSON_THROW_ON_ERROR),
                'status' => 'final', 'recorded_by_staff' => $staffId, 'edited_at' => now(),
            ]);
            $this->writeScores($h->id, $game->id, $c);
            DB::table('checks')->where('kind', 'hand_besar')->where('ref_id', $h->id)->update(['status' => 'abaikan', 'decided_by' => $staffId, 'decided_at' => now()]);
            $this->log($game->id, "Staf memperbaiki hand #{$h->number}: {$h->faan} jadi {$c['faan']} poin", null, $staffId);
            $this->audit->record('perbaiki_hand', "game #{$game->id} hand #{$h->number}", $staffId);

            return (int) $game->id;
        });
    }

    public function voidHand(int $handId, string $reason, int $staffId): int
    {
        return DB::transaction(function () use ($handId, $reason, $staffId): int {
            $h = DB::table('hands')->where('id', $handId)->lockForUpdate()->first() ?? throw DomainFail::notFound('Hand tidak ditemukan.');
            if ($h->status === 'batal') {
                throw DomainFail::conflict('Hand ini sudah dihapus.');
            }
            DB::table('hands')->where('id', $h->id)->update(['status' => 'batal', 'void_reason' => mb_substr($reason, 0, 255), 'voided_by_staff' => $staffId, 'edited_at' => now()]);
            DB::table('checks')->where('kind', 'hand_besar')->where('ref_id', $h->id)->update(['status' => 'abaikan', 'decided_by' => $staffId, 'decided_at' => now()]);
            $this->log($h->game_id, "Staf menghapus hand #{$h->number}".($reason !== '' ? ": {$reason}" : ''), null, $staffId);
            $this->audit->record('batal_hand', "game #{$h->game_id} hand #{$h->number} {$reason}", $staffId);

            return (int) $h->game_id;
        });
    }

    /**
     * Hand yang terlanjur dihapus dihitung lagi, di skor meja dan di peringkat.
     */
    public function restoreHand(int $handId, int $staffId): int
    {
        return DB::transaction(function () use ($handId, $staffId): int {
            $h = DB::table('hands')->where('id', $handId)->lockForUpdate()->first() ?? throw DomainFail::notFound('Hand tidak ditemukan.');
            if ($h->status !== 'batal') {
                throw DomainFail::conflict('Hand ini tidak sedang dihapus.');
            }
            DB::table('hands')->where('id', $h->id)->update(['status' => 'final', 'void_reason' => '', 'voided_by_staff' => null, 'edited_at' => now()]);
            $this->log($h->game_id, "Staf memulihkan hand #{$h->number}", null, $staffId);
            $this->audit->record('pulihkan_hand', "game #{$h->game_id} hand #{$h->number}", $staffId);

            return (int) $h->game_id;
        });
    }

    public function approve(int $handId, int $staffId): void
    {
        DB::transaction(function () use ($handId, $staffId): void {
            $h = DB::table('hands')->where('id', $handId)->lockForUpdate()->first();
            if ($h === null || $h->status !== 'tunda') {
                throw DomainFail::conflict('Hand ini tidak menunggu persetujuan.');
            }
            DB::table('hands')->where('id', $h->id)->update(['status' => 'final']);
            DB::table('checks')->where('kind', 'hand_besar')->where('ref_id', $h->id)->update(['status' => 'abaikan', 'decided_by' => $staffId, 'decided_at' => now()]);
            $this->log($h->game_id, "Staf menyetujui hand besar #{$h->number} ({$h->faan} poin)", null, $staffId);
        });
    }

    // ---------- daftar game untuk staf ----------

    /**
     * @return array{rows: list<array<string, mixed>>, meta: array<string, int>}
     */
    public function list(?string $day, ?int $tableId, ?string $status, PageInput $page): array
    {
        $q = DB::table('games as g')->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')->orderByDesc('g.id');
        if ($day !== null) {
            [$a, $b] = BusinessDay::range($day, (int) $this->settings->get('day_cutoff', 0));
            $q->where('g.started_at', '>=', $a)->where('g.started_at', '<', $b);
        }
        if ($tableId !== null) {
            $q->where('g.table_id', $tableId);
        }
        if ($status !== null) {
            $q->where('g.status', $status);
        }
        ['rows' => $rows, 'meta' => $meta] = $page->get($q, ['g.*', 't.name as table_name']);
        $out = [];
        foreach ($rows as $r) {
            $players = DB::table('game_seats as gs')->leftJoin('members as m', 'm.id', '=', 'gs.member_id')
                ->whereIn('gs.id', DB::table('game_seats')->where('game_id', $r->id)->groupBy('seat')->selectRaw('MAX(id)'))
                ->orderBy('gs.seat')->get(['m.nickname', 'gs.guest_name'])->map(fn (object $p): string => (string) ($p->nickname ?? $p->guest_name))->all();
            $out[] = (array) $r + [
                'hands' => DB::table('hands')->where('game_id', $r->id)->where('status', '!=', 'batal')->whereIn('kind', ['menang', 'seri', 'manual'])->count(),
                'players' => array_values(array_filter($players)),
            ];
        }

        return ['rows' => $out, 'meta' => $meta];
    }

    // ---------- pembantu ----------

    /**
     * @param  array{kind: string, winner?: int, scores: list<int>}  $c
     */
    private function writeScores(int $handId, int $gameId, array $c): void
    {
        // Hand yang diperbaiki: pemilik poinnya tetap, hanya angkanya yang berubah. Ini juga berlaku di game yang sudah selesai.
        $old = DB::table('hand_scores')->where('hand_id', $handId)->pluck('seat');
        if ($old->isNotEmpty()) {
            foreach ($old as $seat) {
                DB::table('hand_scores')->where('hand_id', $handId)->where('seat', $seat)->update([
                    'points' => $c['scores'][$seat] ?? 0, 'won' => $c['kind'] === 'menang' && ($c['winner'] ?? null) === (int) $seat,
                ]);
            }

            return;
        }
        $rows = [];
        foreach ($this->state->liveSeats($gameId) as $x) {
            if ($x->member_id !== null) {
                $rows[] = ['hand_id' => $handId, 'member_id' => $x->member_id, 'played_by' => $x->member_id, 'seat' => $x->seat, 'points' => $c['scores'][$x->seat] ?? 0,
                    'won' => $c['kind'] === 'menang' && ($c['winner'] ?? null) === (int) $x->seat];
            }
        }
        if ($rows !== []) {
            DB::table('hand_scores')->insert($rows);
        }
    }

    private function seatMember(int $gameId, int $seat): ?int
    {
        $id = DB::table('game_seats')->where('game_id', $gameId)->where('seat', $seat)->whereNull('left_at')->value('member_id');

        return $id !== null ? (int) $id : null;
    }

    private function nick(int $memberId): string
    {
        return (string) DB::table('members')->where('id', $memberId)->value('nickname');
    }

    public function log(int $gameId, string $text, ?int $member = null, ?int $staff = null): void
    {
        DB::table('game_log')->insert(['game_id' => $gameId, 'message' => mb_substr($text, 0, 500), 'member_id' => $member, 'staff_id' => $staff, 'occurred_at' => now()]);
    }
}
