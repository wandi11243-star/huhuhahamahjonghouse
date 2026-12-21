<?php

declare(strict_types=1);

use App\Modules\Pos\Services\TablePricing;
use Carbon\CarbonImmutable;

/**
 * @return array<string, mixed>
 */
function pricingFixture(): array
{
    return json_decode((string) file_get_contents(__DIR__.'/../../../fixtures/pricing.json'), true, 512, JSON_THROW_ON_ERROR);
}

dataset('pricingCases', fn () => array_map(fn (array $c): array => [$c['name'], $c], pricingFixture()['cases']));

it('charges like the legacy engine: :dataset', function (string $name, array $case): void {
    $pricing = $case['pricing_override'] ?? pricingFixture()['pricing'];
    $start = CarbonImmutable::createFromTimestampMsUTC($case['started_at']);
    $end = CarbonImmutable::createFromTimestampMsUTC($case['ended_at']);

    $result = TablePricing::charge(
        ['mode' => $case['mode'], 'planned_min' => $case['planned_min'], 'pricing' => $pricing],
        $start,
        $end,
    );

    expect($result)->toEqual($case['expected']);
})->with('pricingCases');

it('rounds billed minutes by block and grace', function (): void {
    $p = ['block' => 15, 'grace' => 5, 'min_rent' => 30];

    expect(TablePricing::billedMinutes(10, $p))->toBe(30)
        ->and(TablePricing::billedMinutes(10, $p, false))->toBe(15)
        ->and(TablePricing::billedMinutes(4, $p, false))->toBe(0)
        ->and(TablePricing::billedMinutes(50, $p))->toBe(45)
        ->and(TablePricing::billedMinutes(51, $p))->toBe(60);
});

it('bills per minute after the one hour minimum', function (): void {
    $p = ['block' => 1, 'grace' => 0, 'min_rent' => 60];

    expect(TablePricing::billedMinutes(40, $p))->toBe(60)
        ->and(TablePricing::billedMinutes(89, $p))->toBe(89)
        ->and(TablePricing::billedMinutes(89.6, $p))->toBe(89)
        ->and(TablePricing::billedMinutes(0.5, $p, false))->toBe(0);
});

it('accepts a pricing snapshot stored as JSON', function (): void {
    $start = CarbonImmutable::parse('2026-03-04 14:00', 'Asia/Jakarta');
    $result = TablePricing::charge(
        ['mode' => 'terbuka', 'pricing' => json_encode(pricingFixture()['pricing'])],
        $start,
        $start->addMinutes(60),
    );

    expect($result['amount'])->toBe(30000);
});

it('reports whole elapsed minutes for fixed-time overage billed per minute', function (): void {
    $pricing = array_replace(pricingFixture()['pricing'], ['block' => 1, 'grace' => 0, 'min_rent' => 60]);
    $start = CarbonImmutable::parse('2026-03-04 14:00', 'Asia/Jakarta');
    $result = TablePricing::charge(
        ['mode' => 'jam', 'planned_min' => 60, 'pricing' => $pricing],
        $start,
        $start->addMinutes(89)->addSeconds(36),
    );

    expect($result['minutes'])->toBe(89)
        ->and(array_sum(array_column($result['lines'], 'minutes')))->toBe(89);
});
