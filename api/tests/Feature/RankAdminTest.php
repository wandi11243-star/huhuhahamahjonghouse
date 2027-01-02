<?php

declare(strict_types=1);

use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
    // Kamis malam 10 Desember 2026, 20.00 WIB.
    $this->travelTo('2026-12-10 13:00:00');
});

function rankGame(string $at): int
{
    return DB::table('games')->insertGetId(['ruleset' => 'orama108', 'status' => 'selesai', 'started_at' => $at, 'ended_at' => $at]);
}

function rankHand(int $gameId, int $memberId, int $points, string $at): void
{
    $n = DB::table('hands')->where('game_id', $gameId)->count() + 1;
    $hand = DB::table('hands')->insertGetId(['game_id' => $gameId, 'number' => $n, 'kind' => 'menang', 'winner' => 0, 'faan' => 5,
        'scores' => json_encode([$points, 0, 0, 0]), 'status' => 'final', 'occurred_at' => $at]);
    DB::table('hand_scores')->insert(['hand_id' => $hand, 'member_id' => $memberId, 'played_by' => $memberId, 'seat' => 0, 'points' => $points, 'won' => true]);
}

/**
 * @return array<string, int>
 */
function rankPoints(object $test, string $period): array
{
    $rows = $test->getJson("/api/v1/pos/ranks?period={$period}")->assertOk()->json('data.rows');

    return array_column($rows, 'points', 'nickname');
}

it('lets the owner reset tonight, reset one member, hide a game, and undo, without deleting any hand', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $a = financeMember('Ani');
    $b = financeMember('Budi');
    $yesterday = rankGame('2026-12-09 13:00:00');
    rankHand($yesterday, $a->id, 40, '2026-12-09 13:30:00');
    $tonight = rankGame('2026-12-10 12:00:00');
    rankHand($tonight, $a->id, 30, '2026-12-10 12:10:00');
    rankHand($tonight, $b->id, 20, '2026-12-10 12:20:00');
    $hands = DB::table('hand_scores')->count();

    expect(rankPoints($this, 'malam'))->toBe(['Ani' => 30, 'Budi' => 20])
        ->and(rankPoints($this, 'minggu'))->toBe(['Ani' => 70, 'Budi' => 20]);

    // Reset malam ini untuk semua: papan malam kosong, papan minggu tetap.
    $reset = $this->postJson('/api/v1/pos/ranks/reset', ['scope' => 'malam', 'reason' => 'mulai turnamen'])->assertOk()->json('data.id');
    expect(rankPoints($this, 'malam'))->toBe([])
        ->and(rankPoints($this, 'minggu'))->toBe(['Ani' => 70, 'Budi' => 20])
        ->and($this->getJson('/api/v1/public/leaderboard?period=malam')->json('data.rows'))->toBe([]);

    $this->travelTo('2026-12-10 13:05:00');
    rankHand($tonight, $a->id, 10, '2026-12-10 13:04:00');
    expect(rankPoints($this, 'malam'))->toBe(['Ani' => 10]);

    $this->postJson("/api/v1/pos/ranks/changes/{$reset}/undo")->assertOk();
    $this->postJson("/api/v1/pos/ranks/changes/{$reset}/undo")->assertStatus(409);
    expect(rankPoints($this, 'malam'))->toBe(['Ani' => 40, 'Budi' => 20]);

    // Reset dari 0 untuk satu member: hilang dari semua papan sampai main lagi.
    $this->postJson('/api/v1/pos/ranks/reset', ['scope' => 'semua', 'member_id' => $b->id])->assertOk();
    expect(rankPoints($this, 'minggu'))->toBe(['Ani' => 80])->and(rankPoints($this, 'bulan'))->toBe(['Ani' => 80]);

    // Sembunyikan satu game milik Ani.
    $this->postJson('/api/v1/pos/ranks/hide', ['member_id' => $a->id, 'game_id' => $yesterday, 'reason' => 'salah catat'])->assertOk();
    $this->postJson('/api/v1/pos/ranks/hide', ['member_id' => $a->id, 'game_id' => $yesterday])->assertStatus(409);
    $this->postJson('/api/v1/pos/ranks/hide', ['member_id' => $b->id, 'game_id' => $yesterday])->assertStatus(404);
    expect(rankPoints($this, 'minggu'))->toBe(['Ani' => 40]);

    $games = $this->getJson("/api/v1/pos/ranks/members/{$a->id}?period=minggu")->assertOk()->json('data.games');
    $old = collect($games)->firstWhere('game_id', $yesterday);
    expect($old['points'])->toBe(40)->and($old['counted'])->toBe(0)->and($old['hidden_id'])->toBeInt()
        ->and(collect($games)->firstWhere('game_id', $tonight)['counted'])->toBe(40);

    $changes = $this->getJson('/api/v1/pos/ranks?period=malam')->json('data.changes');
    expect(array_column($changes, 'kind'))->toBe(['hide', 'reset', 'reset'])
        ->and($changes[2]['undone_at'])->not->toBeNull()->and($changes[2]['reason'])->toBe('mulai turnamen')
        ->and($changes[1]['nickname'])->toBe('Budi')->and($changes[0]['staff_name'])->toBe('Bu Owner')
        ->and(DB::table('hand_scores')->count())->toBe($hands + 1)
        ->and(DB::table('audit_log')->where('action', 'reset_peringkat')->count())->toBe(2);
});

it('keeps ranking changes for the owner only', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->getJson('/api/v1/pos/ranks')->assertStatus(403);
    $this->postJson('/api/v1/pos/ranks/reset', ['scope' => 'semua'])->assertStatus(403);

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->postJson('/api/v1/pos/ranks/reset', ['scope' => 'minggu'])->assertStatus(422);
    $this->postJson('/api/v1/pos/ranks/reset', ['scope' => 'semua', 'member_id' => 999999])->assertStatus(404);
    $this->getJson('/api/v1/pos/ranks?period=tahun')->assertStatus(422);
});
