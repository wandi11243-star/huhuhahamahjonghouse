<?php

declare(strict_types=1);

use App\Modules\Game\Mahjong\HandEvaluator;
use App\Modules\Game\Mahjong\Scoring;

/**
 * Fixture yang sama dipakai oleh Vitest di web/ (fixtures/mahjong.json di akar repo).
 *
 * @return array<string, mixed>
 */
function mahjongFixture(): array
{
    return json_decode((string) file_get_contents(__DIR__.'/../../../fixtures/mahjong.json'), true, 512, JSON_THROW_ON_ERROR);
}

dataset('hands', fn () => array_map(fn (array $c): array => [$c['name'], $c], mahjongFixture()['hands']));
dataset('handScores', fn () => array_map(fn (array $c): array => [$c['rule'].' '.json_encode($c['args']), $c], mahjongFixture()['handScores']));
dataset('combos', fn () => array_map(fn (array $c): array => [($c['rule'] ?? 'orama108').' '.json_encode($c['picks']).' j'.$c['jokers'], $c], mahjongFixture()['combos']));

it('reads hand: :dataset', function (string $name, array $case): void {
    $result = HandEvaluator::evaluate($case['tiles'], $case['ctx'] ?: []);

    expect($result['ok'])->toBe($case['ok']);
    if ($case['ok']) {
        expect($result['faan'])->toBe($case['faan'])
            ->and(array_column($result['lines'], 'id'))->toBe($case['ids'])
            ->and(array_column($result['lines'], 'points'))->toBe($case['points'])
            ->and($result['jokers'])->toBe($case['jokers'])
            ->and($result['flowers'])->toBe($case['flowers']);
    }
})->with('hands');

it('moves hand scores: :dataset', function (string $name, array $case): void {
    $a = $case['args'];
    expect(Scoring::handScores($case['rule'], $a['winner'], $a['from'], $a['faan'], $a['players'] ?? 4, $a['dealer'] ?? null))->toBe($case['scores']);
})->with('handScores');

it('scores kong and penalty like the legacy engine', function (): void {
    foreach (mahjongFixture()['kongScores'] as $c) {
        expect(Scoring::kongScores($c['rule'], $c['seat'], $c['kind']))->toBe($c['scores']);
    }
    foreach (mahjongFixture()['penaltyScores'] as $c) {
        expect(Scoring::penaltyScores($c['rule'], $c['seat'], $c['players']))->toBe($c['scores']);
    }
});

it('scores combo picks: :dataset', function (string $name, array $case): void {
    $picks = [];
    foreach ($case['picks'] as $id => $n) {
        $picks[(int) $id] = $n;
    }
    $r = Scoring::scoreCombos($picks, $case['jokers'], $case['rule'] ?? 'orama108');

    expect($r['faan'])->toBe($case['faan'])
        ->and(array_column($r['lines'], 'id'))->toBe($case['ids'])
        ->and($r['dropped'])->toBe($case['dropped']);
})->with('combos');

it('scores instant hands', function (): void {
    foreach (mahjongFixture()['instant'] as $c) {
        expect(Scoring::instantHand($c['kind'])['faan'])->toBe($c['faan']);
    }
});
