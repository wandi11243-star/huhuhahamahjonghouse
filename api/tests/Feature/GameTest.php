<?php

declare(strict_types=1);

use App\Exceptions\DomainFail;
use App\Modules\Game\Services\HandComputer;
use App\Modules\Venue\Services\SettingsService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

function gameTable(): array
{
    $t = DB::table('venue_tables')->where('active', true)->orderBy('id')->first();

    return [(int) $t->id, (string) $t->code];
}

it('seats members, records hands with the dealer staying after a dealer win, and ends with play points', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $a = financeMember('Ani');
    $b = financeMember('Budi');

    $this->getJson("/api/v1/play/table/{$code}")->assertOk()->assertJsonPath('data.running', true)->assertJsonPath('data.game', null);
    $this->postJson('/api/v1/play/join', ['code' => $code])->assertStatus(401);

    memberLogin($a);
    $this->getJson('/api/v1/member/card')->assertOk()->assertJsonPath('data.active_table', null);
    $this->postJson('/api/v1/play/join', ['code' => $code])->assertOk()->assertJsonPath('data.seat', 0);
    $this->getJson('/api/v1/member/card')->assertOk()->assertJsonPath('data.active_table', $code);
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'seri'])->assertStatus(409);
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 1, 'name' => 'Tamu Rudi'])->assertOk();

    $win = ['code' => $code, 'kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1, 3 => 1]]];
    $this->postJson('/api/v1/play/preview', $win)->assertOk()->assertJsonPath('data.faan', 5)->assertJsonPath('data.scores.0', 30);
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1]]])
        ->assertStatus(422);
    $game = $this->postJson('/api/v1/play/hand', $win)->assertOk()->json('data.game');
    // Hand dari pilih kombinasi tidak punya susunan ubin, jadi hand terbaik tanpa gambar ubin.
    $this->getJson('/api/v1/member/card')->assertOk()->assertJsonPath('data.best_hands.0.faan', 5)->assertJsonPath('data.best_hands.0.tiles', null);
    expect($game['seats'][0]['total'])->toBe(30)->and($game['position']['dealer'])->toBe(0)->and($game['hands'][0]['title'])->toContain('makan buangan');

    memberLogin($b);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 2])->assertOk()->assertJsonPath('data.seat', 2);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertStatus(409);
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'kong', 'seat' => 2, 'kong' => 'tertutup'])->assertOk();
    $this->postJson('/api/v1/play/end', ['code' => $code])->assertOk();
    $this->getJson('/api/v1/member/card')->assertOk()->assertJsonPath('data.active_table', null);

    expect(DB::table('games')->where('table_id', $tableId)->value('status'))->toBe('selesai')
        ->and(DB::table('loyalty_moves')->where('member_id', $b->id)->where('kind', 'datang')->exists())->toBeTrue()
        ->and((int) DB::table('hand_scores')->where('member_id', $b->id)->sum('points'))->toBe(6);
});

it('holds a big hand for staff approval and hides it from the ranking until approved', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    app(SettingsService::class)->set('big_hand_faan', 10);
    $m = financeMember('Cici');
    memberLogin($m);
    $this->postJson('/api/v1/play/join', ['code' => $code])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 1, 'name' => 'Tamu'])->assertOk();

    $id = $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'menang', 'winner' => 0, 'input' => ['mode' => 'instant', 'instant' => '4joker']])
        ->assertOk()->json('data.id');
    expect(DB::table('hands')->where('id', $id)->value('status'))->toBe('tunda');
    $this->getJson('/api/v1/public/leaderboard?period=malam')->assertOk()->assertJsonCount(0, 'data.rows');
    $this->getJson('/api/v1/pos/checks/game')->assertOk()->assertJsonCount(1, 'data.pending');

    $this->postJson("/api/v1/pos/hands/{$id}/approve")->assertOk();
    $rows = $this->getJson('/api/v1/public/leaderboard?period=malam')->assertOk()->json('data.rows');
    expect($rows)->toHaveCount(1)->and($rows[0]['nickname'])->toBe('Cici')->and($rows[0]['playing'])->toBeTrue();
    $this->postJson("/api/v1/pos/hands/{$id}/approve")->assertStatus(409);
});

it('lets only the recorder cancel the last hand and staff fix or void any hand', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    $a = financeMember('Dina');
    $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => 0, 'member_id' => $a->id])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => 1, 'guest_name' => 'Tamu'])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 1, 'ruleset' => chickenRule()])->assertOk();

    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'menang', 'winner' => 0, 'from' => 1])->assertOk();
    $h1 = (int) DB::table('hands')->where('game_id', $gameId)->value('id');
    $card = collect($this->getJson('/api/v1/pos/tables')->assertOk()->json('data.tables'))->firstWhere('id', $tableId);
    expect($card['game'])->toBe(['id' => $gameId, 'players' => 'Dina, Tamu', 'seated' => 2, 'hands' => 1]);
    expect(json_decode((string) DB::table('hands')->where('id', $h1)->value('scores'), true))->toBe([14, -6, -4, -4]);

    $this->postJson("/api/v1/pos/hands/{$h1}/edit", ['kind' => 'menang', 'winner' => 0])->assertOk();
    expect(json_decode((string) DB::table('hands')->where('id', $h1)->value('scores'), true))->toBe([18, -6, -6, -6]);
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'kong', 'seat' => 0, 'kong' => 'terbuka'])->assertStatus(409);

    memberLogin($a);
    $this->postJson("/api/v1/play/hand/{$h1}/cancel")->assertStatus(403);

    $this->postJson("/api/v1/pos/hands/{$h1}/void", ['reason' => 'salah catat'])->assertOk();
    expect(DB::table('hands')->where('id', $h1)->value('status'))->toBe('batal')
        ->and(DB::table('audit_log')->where('action', 'batal_hand')->exists())->toBeTrue();
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 2])->assertOk();
});

it('ranks by points, awards finished seasons once, and lets only the owner exclude a member', function (): void {
    $owner = financeStaff('owner', 'Bu Owner');
    financeActAs($owner);
    $m = financeMember('Eko');
    $gameId = DB::table('games')->insertGetId(['ruleset' => 'orama108', 'status' => 'selesai', 'started_at' => '2026-02-01 10:00:00', 'ended_at' => '2026-02-01 12:00:00']);
    $hand = DB::table('hands')->insertGetId(['game_id' => $gameId, 'number' => 1, 'kind' => 'menang', 'winner' => 0, 'faan' => 6, 'scores' => '[48,0,0,0]', 'status' => 'final', 'occurred_at' => '2026-02-01 11:00:00']);
    DB::table('hand_scores')->insert(['hand_id' => $hand, 'member_id' => $m->id, 'played_by' => $m->id, 'seat' => 0, 'points' => 48, 'won' => true]);
    app(SettingsService::class)->set('min_games_season', 1);

    $board = $this->getJson('/api/v1/public/leaderboard?period=musim&key=2026-Q1')->assertOk()->json('data');
    expect($board['rows'][0]['points'])->toBe(48)->and($board['rows'][0]['rank'])->toBe(1);
    $this->getJson('/api/v1/public/leaderboard?period=musim&key=2026-Q9')->assertStatus(422);

    $this->postJson('/api/v1/pos/seasons/2999-Q1/award')->assertStatus(409);
    $this->postJson('/api/v1/pos/seasons/2026-Q1/award')->assertOk();
    $this->postJson('/api/v1/pos/seasons/2026-Q1/award')->assertStatus(409);
    expect(DB::table('season_awards')->where('season', '2026-Q1')->value('place'))->toBe(1);

    $this->postJson('/api/v1/pos/checks/pattern', ['member_id' => $m->id, 'decision' => 'keluarkan', 'reason' => 'curiga'])->assertOk();
    expect(DB::table('rank_exclusions')->where('member_id', $m->id)->exists())->toBeTrue();
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/checks/pattern', ['member_id' => $m->id, 'decision' => 'abaikan'])->assertStatus(403);
});

it('runs a tournament: signup, quota, draw tables, play, finish a round and rank the event', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $tableIds = DB::table('venue_tables')->where('active', true)->orderBy('id')->limit(2)->pluck('id')->all();
    $members = collect(range(1, 4))->map(fn (int $i) => financeMember("Peserta{$i}"));

    $form = ['name' => 'Turnamen Akhir Tahun', 'date' => '2030-01-10', 'time' => '19:00', 'rounds' => 2, 'max_players' => 4, 'table_ids' => $tableIds, 'prize' => 'Trofi'];
    $this->postJson('/api/v1/pos/events', array_merge($form, ['prize' => 'Rp 500.000']))->assertStatus(422);
    $id = $this->postJson('/api/v1/pos/events', $form)->assertOk()->json('data.id');
    $this->getJson("/api/v1/public/events/{$id}")->assertOk()->assertJsonPath('data.logged_in', false)->assertJsonPath('data.players', []);

    foreach ($members as $m) {
        memberLogin($m);
        $this->postJson("/api/v1/public/events/{$id}/signup")->assertOk();
    }
    memberLogin(financeMember('Kelima'));
    $this->postJson("/api/v1/public/events/{$id}/signup")->assertStatus(409);
    $this->getJson("/api/v1/public/events/{$id}")->assertOk()->assertJsonPath('data.logged_in', true)->assertJsonPath('data.me', null);

    financeActAs(financeStaff('owner', 'Bu Owner 2'));
    $this->postJson("/api/v1/pos/events/{$id}/round")->assertStatus(409);
    foreach ($members as $m) {
        $this->postJson("/api/v1/pos/events/{$id}/players", ['member_id' => $m->id, 'status' => 'hadir'])->assertOk();
    }
    $view = $this->postJson("/api/v1/pos/events/{$id}/round")->assertOk()->json('data');
    expect($view['rounds'])->toHaveCount(1)->and($view['rounds'][0]['tables'])->toHaveCount(1)->and($view['rounds'][0]['tables'][0]['seats'])->toHaveCount(4);
    $this->postJson("/api/v1/pos/events/{$id}/round")->assertStatus(409);
    $this->postJson("/api/v1/pos/events/{$id}/status", ['status' => 'selesai'])->assertStatus(409);

    $gameId = (int) DB::table('games')->where('event_id', $id)->value('id');
    $winner = (int) DB::table('game_seats')->where('game_id', $gameId)->where('seat', 0)->value('member_id');
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1, 3 => 1]]])->assertOk();
    $done = $this->postJson("/api/v1/pos/events/{$id}/round/finish")->assertOk()->json('data');
    expect($done['rounds'][0]['status'])->toBe('selesai')->and($done['standing'][0]['member_id'])->toBe($winner)->and($done['standing'][0]['points'])->toBe(30);
    $this->postJson("/api/v1/pos/events/{$id}/status", ['status' => 'selesai'])->assertOk();

    $this->getJson('/api/v1/public/events')->assertOk()->assertJsonPath('data.0.players', 4);
    $this->postJson('/api/v1/pos/events', $form)->assertOk();
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/events', $form)->assertStatus(403);
});

it('scores HK New 18 half spicy hands with the dealer paying and receiving double', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => 0, 'member_id' => financeMember('Eka')->id])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => 1, 'guest_name' => 'Tamu'])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 0, 'ruleset' => 'hk18'])->assertOk();
    $win = fn (int $winner, ?int $from, array $picks, string $mode = 'combos'): array => ['kind' => 'menang', 'winner' => $winner, 'from' => $from, 'input' => ['mode' => $mode, 'picks' => $picks]];

    // Tarik sendiri ditambahkan otomatis: Semua Pong 3 + Tarik sendiri 1 = 4 faan (16), dealer bayar 2x.
    $this->postJson("/api/v1/pos/games/{$gameId}/preview", $win(1, null, [102 => 1]))->assertOk()
        ->assertJsonPath('data.faan', 4)->assertJsonPath('data.scores', [-32, 64, -16, -16]);
    // Kurang dari 3 faan, combo khusus dealer untuk non-dealer, dan mode ubin ditolak.
    $this->postJson("/api/v1/pos/games/{$gameId}/preview", $win(0, 1, [101 => 1, 122 => 1]))->assertStatus(422);
    $this->postJson("/api/v1/pos/games/{$gameId}/preview", $win(1, null, [157 => 1]))->assertStatus(422);
    $this->postJson("/api/v1/pos/games/{$gameId}/preview", $win(0, 1, [], 'tiles'))->assertStatus(422);

    // Dealer menang dari buangan: Tarik sendiri dibuang, 5 faan (24), pembuang 2x2, lainnya 2x.
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", $win(0, 1, [103 => 1, 141 => 1, 146 => 1, 153 => 1]))->assertOk();
    $first = DB::table('hands')->where('game_id', $gameId)->orderBy('id')->first();
    expect((int) $first->faan)->toBe(5)->and(json_decode((string) $first->scores, true))->toBe([192, -96, -48, -48]);

    // Hand limit dijumlah 19, dihitung 13 (384). Dealer sekarang kursi 1.
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", $win(2, 3, [115 => 1, 146 => 1]))->assertOk();
    $last = DB::table('hands')->where('game_id', $gameId)->orderByDesc('id')->first();
    expect((int) $last->faan)->toBe(13)->and(json_decode((string) $last->scores, true))->toBe([-384, -768, 1920, -768]);

    $rules = $this->getJson('/api/v1/public/rules')->assertOk()->json('data.rules');
    expect(collect($rules)->firstWhere('key', 'hk18'))->toMatchArray(['minFaan' => 3, 'maxFaan' => 13, 'faan' => true]);
});

it('lets beginners win below 5 points and keeps special hands closed', function (): void {
    $computer = app(HandComputer::class);
    $pos = ['round_wind' => 0, 'dealer' => 0];
    $win = fn (string $rule, ?int $from, array $picks): array => $computer->compute($rule, $pos, ['kind' => 'menang', 'winner' => 1, 'from' => $from, 'input' => ['mode' => 'combos', 'picks' => $picks]]);

    expect($win('orama108_pemula', 0, [26 => 1]))->toMatchArray(['faan' => 2, 'scores' => [0, 12, 2, 2]])
        ->and($win('orama108', 0, [7 => 1, 26 => 1])['faan'])->toBe(21)
        ->and($win('orama108', null, [14 => 1, 26 => 1])['faan'])->toBe(43)
        ->and(fn () => $win('orama108', 0, [26 => 1]))->toThrow(DomainFail::class)
        ->and(fn () => $win('orama108_pemula', 0, []))->toThrow(DomainFail::class);
});

function seatFor(int $gameId, int $seat, int $memberId, string $joined, ?string $left): void
{
    DB::table('game_seats')->insert(['game_id' => $gameId, 'seat' => $seat, 'member_id' => $memberId, 'joined_at' => $joined, 'left_at' => $left]);
}

it('keeps a separate ranking for each ruleset that was played', function (): void {
    $this->travelTo('2026-03-18 12:00:00');
    foreach (['orama108' => ['Fani', 48], 'hk18' => ['Gilang', 14]] as $ruleset => [$nickname, $points]) {
        $m = financeMember($nickname);
        $game = DB::table('games')->insertGetId(['ruleset' => $ruleset, 'status' => 'selesai', 'started_at' => '2026-03-10 10:00:00', 'ended_at' => '2026-03-10 12:00:00']);
        $hand = DB::table('hands')->insertGetId(['game_id' => $game, 'number' => 1, 'kind' => 'menang', 'winner' => 0, 'faan' => 6, 'scores' => '[0,0,0,0]', 'status' => 'final', 'occurred_at' => '2026-03-10 11:00:00']);
        DB::table('hand_scores')->insert(['hand_id' => $hand, 'member_id' => $m->id, 'played_by' => $m->id, 'seat' => 0, 'points' => $points, 'won' => true]);
    }

    $main = $this->getJson('/api/v1/public/leaderboard?period=bulan')->assertOk()->json('data');
    $chicken = $this->getJson('/api/v1/public/leaderboard?period=bulan&board=hk18')->assertOk()->json('data');

    expect(array_column($main['rows'], 'nickname'))->toBe(['Fani'])
        ->and($main['board'])->toBe('orama108')
        ->and(array_column($main['boards'], 'key'))->toBe(['orama108', 'hk18', 'jam'])
        ->and(array_column($chicken['rows'], 'nickname'))->toBe(['Gilang']);
});

it('shows season prizes only on the main ruleset board', function (): void {
    $this->getJson('/api/v1/public/leaderboard?period=musim')->assertOk()->assertJsonStructure(['data' => ['prizes', 'awards', 'min_games']]);

    $this->getJson('/api/v1/public/leaderboard?period=musim&board=jam')->assertOk()->assertJsonMissingPath('data.prizes')->assertJsonMissingPath('data.awards');
});

it('ranks hours played without exposing anything but the public name', function (): void {
    $this->travelTo('2026-03-18 12:00:00');
    [$long, $short, $forgotten, $blocked, $voided] = array_map(financeMember(...), ['Hana', 'Iwan', 'Joni', 'Kiki', 'Lala']);
    DB::table('members')->where('id', $blocked->id)->update(['blocked' => true]);
    $game = fn (string $status, string $at): int => DB::table('games')->insertGetId(['ruleset' => 'orama108', 'status' => $status, 'started_at' => $at, 'ended_at' => $at]);

    $first = $game('selesai', '2026-03-10 10:00:00');
    seatFor($first, 0, $long->id, '2026-03-10 10:00:00', '2026-03-10 13:00:00');
    seatFor($first, 1, $short->id, '2026-03-10 10:00:00', '2026-03-10 11:00:00');
    seatFor($first, 2, $blocked->id, '2026-03-10 10:00:00', '2026-03-10 20:00:00');
    // Lupa ditutup 30 jam: dihitung paling lama 12 jam.
    seatFor($game('selesai', '2026-03-11 10:00:00'), 0, $forgotten->id, '2026-03-11 10:00:00', '2026-03-12 16:00:00');
    seatFor($game('batal', '2026-03-12 10:00:00'), 0, $voided->id, '2026-03-12 10:00:00', '2026-03-12 15:00:00');

    $rows = $this->getJson('/api/v1/public/leaderboard?period=bulan&board=jam')->assertOk()->json('data.rows');

    expect(array_column($rows, 'minutes', 'nickname'))->toBe(['Joni' => 720, 'Hana' => 180, 'Iwan' => 60])
        ->and(array_column($rows, 'rank'))->toBe([1, 2, 3])
        ->and(array_keys($rows[0]))->toEqualCanonicalizing(['member_id', 'nickname', 'avatar', 'minutes', 'games', 'rank', 'playing']);
});

it('rejects an unknown ranking board', function (): void {
    $this->getJson('/api/v1/public/leaderboard?board=uang')->assertStatus(422);
});

it('lets the first member who scans start the table, the timer, and the bill', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/shifts/open', ['opening_cash' => 100000])->assertSuccessful();
    [$tableId, $code] = gameTable();
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertStatus(401);
    $first = financeMember('Mona');
    $second = financeMember('Nino');

    memberLogin($first);
    $offer = $this->getJson("/api/v1/play/table/{$code}")->assertOk()->assertJsonPath('data.self_start.allowed', true)->json('data.self_start');
    expect($offer['rate'])->toBeGreaterThan(0);
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertOk()->assertJsonPath('data.seat', 0);
    $this->getJson("/api/v1/play/table/{$code}")->assertJsonPath('data.running', true)->assertJsonPath('data.seated', true)->assertJsonPath('data.self_start', null);

    // Pemain kedua yang menekan tombol hampir bersamaan cukup ikut duduk.
    memberLogin($second);
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertOk()->assertJsonPath('data.seat', 1);

    $session = DB::table('table_sessions')->where('table_id', $tableId)->get();
    expect($session)->toHaveCount(1)->and($session[0]->mode)->toBe('terbuka')->and($session[0]->started_by)->toBeNull()
        ->and((int) DB::table('bills')->where('session_id', $session[0]->id)->value('member_id'))->toBe((int) $first->id)
        ->and(DB::table('audit_log')->where('action', 'meja_dimulai_pemain')->count())->toBe(1);
    $card = collect($this->getJson('/api/v1/pos/tables')->assertOk()->json('data.tables'))->firstWhere('id', $tableId);
    expect($card['started_by'])->toBeNull()->and($card['game']['seated'])->toBe(2);

    $this->postJson("/api/v1/pos/sessions/{$session[0]->id}/stop")->assertOk();
});

it('refuses a self start that the venue did not allow', function (string $case, string $message): void {
    [$tableId, $code] = gameTable();
    $staff = financeStaff('kasir', 'Sari');
    $m = financeMember('Oki');
    if ($case !== 'tutup') {
        DB::table('shifts')->insert(['staff_id' => $staff->id, 'opened_at' => now(), 'opening_cash' => 0]);
    }
    if ($case === 'mati') {
        app(SettingsService::class)->set('guest_start', 0);
    }
    if ($case === 'dipesan') {
        DB::table('reservations')->insert(['table_id' => $tableId, 'name' => 'Pak Budi', 'start_at' => now()->addMinutes(30), 'created_at' => now()]);
    }
    if ($case === 'tagihan') {
        $other = DB::table('venue_tables')->where('active', true)->where('id', '!=', $tableId)->value('id');
        $session = DB::table('table_sessions')->insertGetId(['table_id' => $other, 'started_at' => now()]);
        DB::table('bills')->insert(['session_id' => $session, 'member_id' => $m->id, 'opened_at' => now()]);
    }

    memberLogin($m);
    $page = $this->getJson("/api/v1/play/table/{$code}")->assertOk()->json('data.self_start');
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertStatus(409);

    expect($page['allowed'])->toBeFalse()->and($page['reason'])->toContain($message)->and($page['reason'])->not->toContain('Pak Budi')
        ->and(DB::table('table_sessions')->where('table_id', $tableId)->exists())->toBeFalse();
})->with([
    'setting off' => ['mati', 'Minta kasir'],
    'no open shift' => ['tutup', 'Kasir belum membuka shift'],
    'reserved by someone else' => ['dipesan', 'sudah dipesan'],
    'member still has an open table bill' => ['tagihan', 'tagihan meja'],
]);

it('lets the member who reserved the table start it and marks them as arrived', function (): void {
    [$tableId, $code] = gameTable();
    DB::table('shifts')->insert(['staff_id' => financeStaff('kasir', 'Sari')->id, 'opened_at' => now(), 'opening_cash' => 0]);
    $m = financeMember('Putri');
    $id = DB::table('reservations')->insertGetId(['table_id' => $tableId, 'member_id' => $m->id, 'name' => 'Putri', 'start_at' => now()->addMinutes(15), 'created_at' => now()]);

    memberLogin($m);
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertOk();

    expect(DB::table('reservations')->where('id', $id)->value('status'))->toBe('datang');
});

it('closes a forgotten game at the time its timer stopped when the next group starts', function (): void {
    $this->travelTo('2026-03-18 10:00:00');
    [$tableId, $code] = gameTable();
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/shifts/open', ['opening_cash' => 100000])->assertSuccessful();
    $old = financeMember('Qori');
    memberLogin($old);
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertOk();
    $this->travelTo('2026-03-18 12:00:00');
    $session = DB::table('table_sessions')->where('table_id', $tableId)->value('id');
    $this->postJson("/api/v1/pos/sessions/{$session}/stop")->assertOk();

    $this->travelTo('2026-03-18 20:00:00');
    memberLogin(financeMember('Rani'));
    $this->postJson('/api/v1/play/start', ['code' => $code])->assertOk()->assertJsonPath('data.seat', 0);

    $game = DB::table('games')->where('session_id', $session)->first();
    expect($game->status)->toBe('selesai')->and((string) $game->ended_at)->toStartWith('2026-03-18 12:00:00')
        ->and((int) DB::table('loyalty_moves')->where('member_id', $old->id)->where('kind', 'jam')->sum('points'))->toBe(2);
});

it('lets the owner switch rulesets off, but never the main one', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/settings', ['rules_off' => 'tarkam_letra'])->assertForbidden();

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->postJson('/api/v1/pos/settings', ['rules_off' => 'orama108'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['rules_off' => 'tarkam_letra,hack'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['rules_off' => 'manual'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['rules_off' => 'tarkam_letra,hk18'])->assertOk()->assertJsonPath('data.rules_off', 'tarkam_letra,hk18');

    $rules = $this->getJson('/api/v1/public/rules')->assertOk();
    expect(array_column($rules->json('data.rules'), 'key'))->not->toContain('tarkam_letra')->not->toContain('hk18')->toContain('orama108')
        ->and($rules->json('data.off'))->toBe(['tarkam_letra', 'hk18']);

    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['ruleset' => 'tarkam_letra'])->assertStatus(422);
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['ruleset' => 'manual'])->assertStatus(422);
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['ruleset' => 'hk18_full'])->assertOk();
    expect(array_column($this->getJson("/api/v1/play/table/{$code}")->assertOk()->json('data.rules'), 'key'))->not->toContain('hk18');

    $form = ['name' => 'Turnamen', 'date' => '2027-01-10', 'time' => '19:00', 'ruleset' => 'hk18'];
    $this->postJson('/api/v1/pos/events', $form)->assertStatus(422);

    // Aturan utama diganti ke yang tadinya mati: otomatis menyala lagi.
    $this->postJson('/api/v1/pos/settings', ['game_ruleset' => 'tarkam_letra'])->assertOk();
    expect($this->getJson('/api/v1/public/rules')->json('data.off'))->toBe(['hk18']);
});

it('turns the Orama round wind every four hands and lets another member carry on', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $a = financeMember('Ani');
    $b = financeMember('Budi');

    memberLogin($a);
    $this->postJson('/api/v1/play/join', ['code' => $code])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 1, 'name' => 'Tamu'])->assertOk();
    foreach (range(1, 3) as $i) {
        $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'seri'])->assertOk();
    }
    $pos = $this->getJson("/api/v1/play/table/{$code}")->assertOk()->json('data.game.position');
    expect($pos['wind_name'])->toBe('Timur')->and($pos['in_babak'])->toBe(4)->and($pos['per'])->toBe(4)->and($pos['dealer'])->toBe(3);

    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'seri'])->assertOk();
    $pos = $this->getJson("/api/v1/play/table/{$code}")->assertOk()->json('data.game.position');
    expect($pos['wind_name'])->toBe('Selatan')->and($pos['in_babak'])->toBe(1)->and($pos['dealer'])->toBe(0);
    $gameId = (int) DB::table('games')->where('table_id', $tableId)->where('status', 'main')->value('id');

    // Ani keluar, Budi duduk di kursinya dan meneruskan game yang sama.
    $this->postJson('/api/v1/play/leave')->assertOk();
    memberLogin($b);
    $this->postJson('/api/v1/play/join', ['code' => $code])->assertOk()->assertJsonPath('data.seat', 0);
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'seri'])->assertOk();
    expect(DB::table('hands')->where('game_id', $gameId)->count())->toBe(5)
        ->and(DB::table('games')->where('id', $gameId)->value('status'))->toBe('main');
});

it('records a score-sheet round under any rule, without requiring it to add up to zero', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    memberLogin(financeMember('Ani'));
    $this->postJson('/api/v1/play/join', ['code' => $code])->assertOk();
    foreach ([1, 2, 3] as $seat) {
        $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => $seat, 'name' => "Tamu {$seat}"])->assertOk();
    }

    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'manual', 'scores' => [200000, 0, 0, 0]])->assertStatus(422);
    $game = $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'manual', 'scores' => [60, -20, -20, -20]])->assertOk()->json('data.game');

    expect($game['ruleset'])->not->toBe('manual')
        ->and($game['seats'][0]['total'])->toBe(60)
        ->and($game['hands'][0]['kind'])->toBe('manual');
});

it('lets anyone at the table remove another player, the dealer included', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $a = financeMember('Ani');
    $b = financeMember('Budi');
    memberLogin($a);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 2, 'name' => 'Tamu'])->assertOk();
    memberLogin($b);
    // Yang tidak duduk di meja tidak bisa mengeluarkan siapa pun.
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 0])->assertStatus(403);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 1])->assertOk();
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 1])->assertStatus(409);
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 3])->assertStatus(409);
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 2])->assertOk();
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 0])->assertOk();
    $seats = $this->getJson("/api/v1/play/table/{$code}")->json('data.game.seats');
    expect(array_column($seats, 'empty'))->toBe([true, false, true, true])
        ->and(DB::table('game_log')->where('message', 'Budi mengeluarkan Ani dari kursi 1')->where('member_id', $b->id)->exists())->toBeTrue();

    // Yang sudah dikeluarkan tidak bisa membalas dari layar lamanya.
    memberLogin($a);
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 1])->assertStatus(403);
});

it('keeps event tables in the hands of staff', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $event = DB::table('events')->insertGetId(['name' => 'Turnamen', 'kind' => 'turnamen', 'starts_at' => now(), 'created_at' => now()]);
    $a = financeMember('Ani');
    memberLogin($a);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 1, 'name' => 'Tamu'])->assertOk();
    DB::table('games')->update(['event_id' => $event]);
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 1])->assertStatus(409);
});

/** Poin tiap member di peringkat malam ini. */
function tonightPoints(): array
{
    return array_column(test()->getJson('/api/v1/public/leaderboard?period=malam')->assertOk()->json('data.rows'), 'points', 'nickname');
}

it('moves the points of a seat to whoever takes it over', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $a = financeMember('Ani');
    $b = financeMember('Budi');
    $c = financeMember('Cici');
    memberLogin($a);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 1, 'name' => 'Tono'])->assertOk();
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1, 3 => 1]]])->assertOk();
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'manual', 'scores' => [20, -40, 20, 0]])->assertOk();
    expect(tonightPoints())->toBe(['Ani' => 50]);

    // Tidak ada pengganti: poin tetap milik yang pergi.
    $this->postJson('/api/v1/play/leave')->assertOk();
    expect(tonightPoints())->toBe(['Ani' => 50]);

    // Budi melanjutkan: semua poin kursi pindah, tapi hand terbaik tetap milik yang memainkannya.
    memberLogin($b);
    $game = $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk()->json('data');
    expect(tonightPoints())->toBe(['Budi' => 50])->and($game)->toHaveKey('seat');
    $row = $this->getJson('/api/v1/public/leaderboard?period=malam')->json('data.rows.0');
    expect($row['wins'])->toBe(0)->and($row['hands'])->toBe(0);
    $this->getJson('/api/v1/member/card')->assertOk()->assertJsonCount(0, 'data.best_hands');
    $view = $this->getJson("/api/v1/play/table/{$code}")->json('data.game');
    expect($view['seats'][0]['total'])->toBe(50)
        ->and($view['hands'][1]['title'])->toBe('Ani makan buangan Tono')
        ->and($view['hands'][1]['names'][0])->toBe('Ani');

    // Tamu tanpa akun diganti member: poin minus ikut pindah.
    memberLogin($c);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 1])->assertOk();
    $minus = (int) $view['seats'][1]['total'];
    expect($minus)->toBeLessThan(0)->and(tonightPoints())->toBe(['Budi' => 50, 'Cici' => $minus]);

    // Member diganti tamu: poinnya tidak dihitung untuk siapa pun, dan kembali saat member duduk lagi.
    $this->postJson('/api/v1/play/kick', ['code' => $code, 'seat' => 0])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 0, 'name' => 'Rudi'])->assertOk();
    expect(tonightPoints())->toBe(['Cici' => $minus]);
    memberLogin($a);
    $this->getJson('/api/v1/member/card')->assertOk()->assertJsonCount(1, 'data.best_hands');
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk();
    expect(tonightPoints())->toBe(['Ani' => 50, 'Cici' => $minus]);
});

it('lists every hand with tiles, filters, pages, and lets staff delete and restore one', function (): void {
    $staff = financeStaff('kasir', 'Sari');
    financeActAs($staff);
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $a = financeMember('Ani');
    memberLogin($a);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk();
    $this->postJson('/api/v1/play/guest', ['code' => $code, 'seat' => 1, 'name' => 'Tono'])->assertOk();
    foreach ([30, 10, -5] as $n) {
        $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'manual', 'scores' => [$n, -$n, 0, 0]])->assertOk();
    }
    $first = (int) DB::table('hands')->min('id');
    DB::table('hands')->where('id', $first)->update(['detail' => json_encode(['tiles' => ['b1', 'b1'], 'lines' => []])]);
    $this->postJson('/api/v1/play/end', ['code' => $code])->assertOk();
    expect(tonightPoints())->toBe(['Ani' => 35]);

    financeActAs($staff);
    $day = app(SettingsService::class)->today();
    $this->getJson('/api/v1/pos/hands?per_page=2')->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonPath('meta', ['page' => 1, 'per_page' => 2, 'total' => 3, 'last_page' => 2]);
    $this->getJson("/api/v1/pos/hands?per_page=2&page=2&from={$day}&to={$day}&table={$tableId}&member={$a->id}&status=final")->assertOk()
        ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $first)->assertJsonPath('data.0.tiles', ['b1', 'b1'])->assertJsonPath('data.0.names.1', 'Tono');
    $this->getJson('/api/v1/pos/hands?to=2020-01-01')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/v1/pos/hands?per_page=101')->assertStatus(422);
    $this->getJson('/api/v1/pos/hands?member=999999')->assertNotFound();
    $this->getJson('/api/v1/pos/hands?status=aneh')->assertStatus(422);

    $this->postJson("/api/v1/pos/hands/{$first}/void", [])->assertStatus(422);
    $this->postJson("/api/v1/pos/hands/{$first}/void", ['reason' => 'Salah input'])->assertOk();
    $this->postJson("/api/v1/pos/hands/{$first}/void", ['reason' => 'Salah input'])->assertStatus(409);
    expect(tonightPoints())->toBe(['Ani' => 5]);
    $this->getJson('/api/v1/pos/hands?status=batal')->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.void_reason', 'Salah input')->assertJsonPath('data.0.voided_by', 'Sari');
    $this->postJson("/api/v1/pos/hands/{$first}/restore")->assertOk();
    $this->postJson("/api/v1/pos/hands/{$first}/restore")->assertStatus(409);
    expect(tonightPoints())->toBe(['Ani' => 35]);

    // Memperbaiki hand di game yang sudah selesai tidak menghilangkan pemilik poinnya.
    $this->postJson("/api/v1/pos/hands/{$first}/edit", ['kind' => 'manual', 'scores' => [40, -40, 0, 0]])->assertOk();
    expect(tonightPoints())->toBe(['Ani' => 45]);
});

it('lists hands per member with their own score and where the points of a replaced seat went', function (): void {
    $staff = financeStaff('kasir', 'Sari');
    financeActAs($staff);
    [$tableId, $code] = gameTable();
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $a = financeMember('Ani');
    $b = financeMember('Budi');
    $c = financeMember('Citra');
    memberLogin($a);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 0])->assertOk();
    memberLogin($b);
    $this->postJson('/api/v1/play/join', ['code' => $code, 'seat' => 1])->assertOk();
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'manual', 'scores' => [-30, 30, 0, 0]])->assertOk();
    $this->postJson('/api/v1/play/hand', ['code' => $code, 'kind' => 'manual', 'scores' => [10, -10, 0, 0]])->assertOk();

    financeActAs($staff);
    $first = (int) DB::table('hands')->min('id');
    DB::table('hand_scores')->where('hand_id', $first)->where('seat', 1)->update(['member_id' => $c->id]);

    $this->getJson('/api/v1/pos/hands/members')->assertOk()->assertJsonPath('meta.total', 3);
    $this->getJson('/api/v1/pos/hands/members?q=bud')->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.nickname', 'Budi')->assertJsonPath('data.0.hands', 2)->assertJsonMissingPath('data.0.phone');
    $this->getJson('/api/v1/pos/hands/members?q=%25')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/v1/pos/hands/members?q='.str_repeat('a', 61))->assertStatus(422);

    // Budi memainkan dua hand, tetapi poin hand pertama milik penggantinya.
    $this->getJson("/api/v1/pos/hands?member={$b->id}&per_page=1")->assertOk()->assertJsonPath('meta.total', 2)
        ->assertJsonPath('meta.points', -10)->assertJsonPath('meta.member.nickname', 'Budi')
        ->assertJsonPath('data.0.own.0', ['seat' => 1, 'points' => -10, 'counted' => true, 'from' => null, 'to' => null]);
    $this->getJson("/api/v1/pos/hands?member={$b->id}&per_page=1&page=2")->assertOk()
        ->assertJsonPath('data.0.own.0', ['seat' => 1, 'points' => 30, 'counted' => false, 'from' => null, 'to' => 'Citra']);
    $this->getJson("/api/v1/pos/hands?member={$c->id}")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.points', 30)
        ->assertJsonPath('data.0.own.0.from', 'Budi');

    $this->postJson("/api/v1/pos/hands/{$first}/void", ['reason' => 'Salah input'])->assertOk();
    $this->getJson("/api/v1/pos/hands?member={$a->id}")->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.points', 10);
});
