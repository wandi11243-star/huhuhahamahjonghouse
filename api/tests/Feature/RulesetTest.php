<?php

declare(strict_types=1);

use App\Modules\Game\Mahjong\Scoring;
use App\Modules\Game\Services\RuleBook;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

/**
 * Meja dengan empat tamu dan aturan $ruleset, dealer pertama kursi 0. Mengembalikan id game.
 */
function seatedGame(string $ruleset): int
{
    $tableId = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    test()->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = (int) test()->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    foreach (['Ani', 'Budi', 'Cici', 'Dodi'] as $i => $n) {
        test()->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => $i, 'guest_name' => $n])->assertOk();
    }
    test()->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 0, 'ruleset' => $ruleset])->assertOk();

    return $gameId;
}

it('offers only Orama, the three HK New tables Tarkam Letra and Chicken Hand, and still shows games played with a retired rule', function (): void {
    $keys = array_column($this->getJson('/api/v1/public/rules')->assertOk()->json('data.rules'), 'key');
    expect($keys)->toBe(['orama108', 'hk18', 'hk18_biasa', 'hk18_full', 'tarkam_letra', 'chicken']);

    financeActAs(financeStaff('kasir', 'Sari'));
    $tableId = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$tableId}/game")->assertOk()->json('data.id');
    foreach (['orama108_pemula', 'manual'] as $old) {
        $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['ruleset' => $old])->assertStatus(422);
    }

    $old = DB::table('games')->insertGetId(['ruleset' => 'manual', 'status' => 'selesai', 'started_at' => now(), 'ended_at' => now()]);
    expect($this->getJson("/api/v1/pos/games/{$old}")->assertOk()->json('data.rule.name'))->toBe('Skor bebas');
});

it('pays HK New by the biasa, half spicy and full spicy tables', function (): void {
    // Kursi 0 makan buangan kursi 1 (bayar 2×); kursi 2 dealer (bayar 2×); kursi 3 bayar 1×.
    $pay = fn (string $key, int $faan): array => Scoring::handScores(RuleBook::get($key), 0, 1, Scoring::capFaan(RuleBook::get($key), $faan), 4, 2);

    expect($pay('hk18_biasa', 5))->toBe([25, -10, -10, -5])
        ->and($pay('hk18', 5))->toBe([120, -48, -48, -24])
        ->and($pay('hk18_full', 5))->toBe([160, -64, -64, -32])
        ->and($pay('hk18_full', 20))->toBe([8192 * 5, -8192 * 2, -8192 * 2, -8192])
        ->and(RuleBook::get('hk18_full')['summary'])->toContain('8 faan = 256');
});

it('plays Tarkam Letra from a 200 balance with entered points, kong paid by each opponent and a false hu penalty', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $gameId = seatedGame('tarkam_letra');
    $hand = fn (array $x) => $this->postJson("/api/v1/pos/games/{$gameId}/hand", $x);

    $hand(['kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'combos', 'picks' => [1 => 1]]])->assertStatus(422);
    $hand(['kind' => 'menang', 'winner' => 0, 'from' => 1, 'input' => ['mode' => 'points', 'points' => 10]])->assertOk();
    $hand(['kind' => 'menang', 'winner' => 2, 'input' => ['mode' => 'points', 'points' => 5]])->assertOk();
    $hand(['kind' => 'kong', 'seat' => 3, 'kong' => 'tertutup'])->assertOk();
    $hand(['kind' => 'penalti', 'seat' => 1])->assertOk();

    $scores = DB::table('hands')->where('game_id', $gameId)->orderBy('id')->pluck('scores')->map(fn (string $s): array => json_decode($s, true))->all();
    expect($scores)->toBe([[40, -20, -10, -10], [-5, -5, 15, -5], [-2, -2, -2, 6], [5, -15, 5, 5]]);

    $view = $this->getJson("/api/v1/pos/games/{$gameId}")->assertOk()->json('data');
    expect(array_column($view['seats'], 'total'))->toBe([238, 158, 208, 196])
        ->and(array_sum(array_column($view['seats'], 'total')))->toBe(800)
        ->and($view['rule']['def']['start'])->toBe(200)
        ->and(end($view['hands'])['lines'][0])->toMatchArray(['name' => 'Poin tangan', 'points' => 10]);
});

it('lets the owner build an HK rule with its own table and a balance rule with entered points', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $base = ['min_faan' => 3, 'max_faan' => 13, 'hands' => 4, 'kong_open' => 0, 'kong_closed' => 0, 'penalty' => 0, 'dealer_stays' => 'never'];

    $hk = $this->postJson('/api/v1/pos/rules', $base + ['name' => 'HK Rumah', 'combos' => 'hk', 'pay' => 'hk', 'table' => 'full'])->assertOk()->json('data.key');
    $this->postJson('/api/v1/pos/rules', $base + ['name' => 'HK Salah', 'combos' => 'hk', 'pay' => 'hk', 'table' => 'pedas'])->assertStatus(422);
    $saldo = $this->postJson('/api/v1/pos/rules', ['min_faan' => 0, 'max_faan' => 0, 'hands' => 4, 'kong_open' => 1, 'kong_closed' => 2, 'penalty' => 5, 'dealer_stays' => 'never',
        'name' => 'Tarkam Rumah', 'combos' => 'entry', 'pay' => 'saldo', 'start' => 100, 'mult' => ['self' => 2, 'from' => 3, 'other' => 1]])->assertOk()->json('data.key');

    $rules = collect($this->getJson('/api/v1/public/rules')->assertOk()->json('data.rules'))->keyBy('key');
    expect($rules[$hk]['table'])->toBe('full')->and($rules[$hk]['summary'])->toContain('tabel full pedas')
        ->and($rules[$saldo]['start'])->toBe(100)
        ->and($rules[$saldo]['summary'])->toContain('Wasit mengisi poin')->toContain('saldo 100')->toContain('tiap lawan bayar 2')->toContain('pelaku -15');

    $gameId = seatedGame($saldo);
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'menang', 'winner' => 1, 'input' => ['mode' => 'points', 'points' => 4]])->assertOk();
    $view = $this->getJson("/api/v1/pos/games/{$gameId}")->assertOk()->json('data');
    expect(array_column($view['seats'], 'total'))->toBe([92, 124, 92, 92]);
});
