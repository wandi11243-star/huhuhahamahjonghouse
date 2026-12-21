<?php

declare(strict_types=1);

use App\Modules\Game\Mahjong\HandEvaluator;
use App\Modules\Game\Mahjong\Scoring;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

/**
 * @return array<string, mixed>
 */
function houseRule(array $over = []): array
{
    return $over + [
        'name' => 'Aturan Rumah', 'combos' => 'orama', 'pay' => 'orama', 'mult' => ['self' => 10, 'win' => 5, 'other' => 2],
        'min_faan' => 3, 'max_faan' => 0, 'hands' => 4, 'kong_open' => 4, 'kong_closed' => 8, 'penalty' => 3,
        'dealer_stays' => 'win', 'values' => [20 => ['v' => 5]], 'off' => [24],
    ];
}

it('lets only the owner build a rule from the templates, and scores games with its own numbers', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/rules', houseRule())->assertForbidden();

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->postJson('/api/v1/pos/rules', houseRule(['pay' => 'orama', 'combos' => 'none']))->assertStatus(422);
    $this->postJson('/api/v1/pos/rules', houseRule(['name' => 'HK New 18 full pedas']))->assertStatus(422);
    $key = $this->postJson('/api/v1/pos/rules', houseRule())->assertOk()->json('data.key');

    $rule = collect($this->getJson('/api/v1/public/rules')->assertOk()->json('data.rules'))->firstWhere('key', $key);
    expect($rule['short'])->toBe('Buatan sendiri · min 3 poin')->and($rule['custom'])->toBeTrue()
        ->and($rule['summary'])->toContain('pemenang 10× poin')->toContain('dealer tetap bila dealer menang');

    $tableId = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    foreach (['Ani', 'Budi', 'Cici', 'Dodi'] as $i => $n) {
        $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => $i, 'guest_name' => $n])->assertOk();
    }
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 0, 'ruleset' => $key])->assertOk();

    // 4 Deret Urut 2 + Setengah Seragam 3 + Trio Naga Merah (diubah jadi 5) = 10; Pasangan 2/8 dimatikan.
    $win = ['kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1, 3 => 1, 20 => 1, 24 => 1]]];
    $game = $this->postJson("/api/v1/pos/games/{$gameId}/hand", $win)->assertOk()->json('data');
    $hand = DB::table('hands')->where('game_id', $gameId)->first();
    expect((int) $hand->faan)->toBe(10)->and(json_decode((string) $hand->scores, true))->toBe([50, 0, 20, 20]);

    // Dealer (kursi 1) menang, jadi tetap dealer; hand berikutnya masih giliran dealer pertama.
    $view = $this->getJson("/api/v1/pos/games/{$gameId}")->assertOk()->json('data');
    expect($view['position']['dealer'])->toBe(0)->and($view['position']['in_babak'])->toBe(1)->and($view['position']['number'])->toBe(2);

    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'kong', 'seat' => 2, 'kong' => 'tertutup'])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'penalti', 'seat' => 3])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'menang', 'winner' => 1, 'from' => 2, 'input' => ['mode' => 'combos', 'picks' => [1 => 1]]])->assertStatus(422);
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'seri'])->assertOk();
    $view = $this->getJson("/api/v1/pos/games/{$gameId}")->assertOk()->json('data');
    expect(array_column($view['seats'], 'total'))->toBe([53, 3, 31, 20])->and($view['position']['dealer'])->toBe(1);
});

it('mixes a combo list with another payment table and caps it at the end of the table', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $key = $this->postJson('/api/v1/pos/rules', houseRule([
        'name' => 'Campuran', 'pay' => 'hk', 'mult' => ['from' => 3, 'dealer' => 1], 'min_faan' => 0, 'max_faan' => 0, 'dealer_stays' => 'never', 'values' => [], 'off' => [],
    ]))->assertOk()->json('data.key');

    $tableId = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 0, 'ruleset' => $key])->assertOk();

    // Tujuh Pasangan 20 poin (tanpa joker), dipotong di 13 karena tabel setengah pedas berhenti di 13 (384).
    $preview = $this->postJson("/api/v1/pos/games/{$gameId}/preview", ['kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [7 => 1]]])
        ->assertOk()->json('data');
    expect($preview['faan'])->toBe(13)->and($preview['scores'])->toBe([384 * 5, -384 * 3, -384, -384]);
});

it('archives a rule but keeps old games readable, never the main one', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $key = $this->postJson('/api/v1/pos/rules', houseRule())->assertOk()->json('data.key');
    $id = (int) substr($key, 1);

    $this->postJson('/api/v1/pos/settings', ['game_ruleset' => 'nggak-ada'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['game_ruleset' => $key])->assertOk();
    $this->postJson("/api/v1/pos/rules/{$id}/archive")->assertStatus(409);
    $this->postJson('/api/v1/pos/settings', ['game_ruleset' => 'orama108', 'rules_off' => $key])->assertOk();

    $gameId = DB::table('games')->insertGetId(['ruleset' => $key, 'status' => 'selesai', 'started_at' => now(), 'ended_at' => now()]);
    $this->postJson("/api/v1/pos/rules/{$id}/archive")->assertOk();

    $rules = $this->getJson('/api/v1/public/rules')->assertOk();
    expect(array_column($rules->json('data.all'), 'key'))->not->toContain($key)->and($rules->json('data.off'))->toBe([]);
    $this->getJson("/api/v1/pos/games/{$gameId}")->assertOk()->assertJsonPath('data.rule.name', 'Aturan Rumah');
    $this->postJson('/api/v1/pos/rules', houseRule(['id' => $id]))->assertNotFound();
});

it('keeps the Orama dealer after a dealer win, and lets the owner change that for built-in rules', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $orama = fn (): array => collect($this->getJson('/api/v1/public/rules')->assertOk()->json('data.rules'))->firstWhere('key', 'orama108');
    expect($orama()['dealerStays'])->toBe('win')->and($orama()['summary'])->toContain('dealer tetap bila dealer menang');

    $tableId = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    foreach (['Ani', 'Budi', 'Cici', 'Dodi'] as $i => $n) {
        $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => $i, 'guest_name' => $n])->assertOk();
    }
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 0, 'ruleset' => 'orama108'])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1, 3 => 1]]])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'seri'])->assertOk();
    $dealer = fn (): int => $this->getJson("/api/v1/pos/games/{$gameId}")->assertOk()->json('data.position.dealer');
    expect($dealer())->toBe(1);

    $this->postJson('/api/v1/pos/settings', ['rule_dealer' => 'manual:win'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['rule_dealer' => 'orama108:kadang'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['rule_dealer' => 'orama108:win_or_draw,hk18:win'])->assertOk();
    expect($dealer())->toBe(0)->and($orama()['dealerStays'])->toBe('win_or_draw');

    $this->postJson('/api/v1/pos/settings', ['rule_dealer' => 'orama108:never'])->assertOk();
    expect($dealer())->toBe(2)->and($orama()['summary'])->toContain('dealer selalu pindah');
});

it('scores an HK house rule with its own points table for each faan', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $hk = ['combos' => 'hk', 'pay' => 'hk', 'mult' => ['from' => 2, 'dealer' => 2], 'min_faan' => 3, 'max_faan' => 13, 'kong_open' => 0, 'kong_closed' => 0,
        'penalty' => 0, 'dealer_stays' => 'never', 'values' => [], 'off' => [], 'table' => 'custom'];
    $this->postJson('/api/v1/pos/rules', houseRule(['name' => 'HK Rumah', 'points' => [1, 2, 3]] + $hk))->assertStatus(422);
    $points = [0, 0, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110];
    $key = $this->postJson('/api/v1/pos/rules', houseRule(['name' => 'HK Rumah', 'points' => $points] + $hk))->assertOk()->json('data.key');

    $rule = collect($this->getJson('/api/v1/public/rules')->assertOk()->json('data.rules'))->firstWhere('key', $key);
    expect($rule['table'])->toBe('custom')->and($rule['points'])->toBe($points)
        ->and($rule['summary'])->toContain('tabel buatan sendiri (3 faan = 10, 5 faan = 30, 13 faan = 110)')
        ->and(Scoring::hkTable($rule))->toBe($points);
});

it('saves illustrated hand patterns and counts an honor pair once with a joker', function (): void {
    financeActAs(financeStaff('owner', 'Pemilik'));
    $pair = ['id' => 1000, 'name' => 'Pasangan honor', 'en' => 'Honor Pair', 'v' => 4, 'tiles' => ['we', 'dr'], 'honorPair' => true];
    $this->postJson('/api/v1/pos/rules', houseRule(['patterns' => [[...$pair, 'tiles' => ['m1']]]]))->assertUnprocessable();
    $key = $this->postJson('/api/v1/pos/rules', houseRule(['patterns' => [$pair]]))->assertOk()->json('data.key');
    $rule = collect($this->getJson('/api/v1/public/rules')->json('data.rules'))->firstWhere('key', $key);
    expect($rule['patterns'][0]['tiles'])->toBe(['we', 'dr']);
    $tiles = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'p2', 'p3', 'p4', 's7', 's7', 's7', 'dr', 'jk'];
    $result = HandEvaluator::evaluate($tiles, ['rule' => $rule]);
    expect(collect($result['lines'])->firstWhere('id', 1000)['points'])->toBe(4);
    expect(Scoring::scoreCombos([1000 => 3], 0, [...$rule, 'combos' => 'hk'])['faan'])->toBe(4);
});
