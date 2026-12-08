<?php

declare(strict_types=1);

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

it('seats members, records hands with the dealer rotating, and ends with play points', function (): void {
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
    expect($game['seats'][0]['total'])->toBe(30)->and($game['position']['dealer'])->toBe(1)->and($game['hands'][0]['title'])->toContain('makan buangan');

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
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 1, 'ruleset' => 'chicken'])->assertOk();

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
    DB::table('hand_scores')->insert(['hand_id' => $hand, 'member_id' => $m->id, 'seat' => 0, 'points' => 48, 'won' => true]);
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
