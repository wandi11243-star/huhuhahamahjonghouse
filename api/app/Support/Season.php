<?php

declare(strict_types=1);

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use InvalidArgumentException;

/**
 * Musim = satu kuartal kalender WIB, kuncinya "2026-Q4".
 */
final class Season
{
    public static function key(CarbonInterface $at): string
    {
        $local = CarbonImmutable::instance($at)->setTimezone(BusinessDay::ZONE);

        return sprintf('%d-Q%d', $local->year, intdiv($local->month - 1, 3) + 1);
    }

    /**
     * Rentang [awal, akhir) satu musim dalam UTC, atau null bila kunci tidak valid.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}|null
     */
    public static function range(string $key): ?array
    {
        if (! preg_match('/^(\d{4})-Q([1-4])$/', $key, $m)) {
            return null;
        }
        $start = CarbonImmutable::create((int) $m[1], ((int) $m[2] - 1) * 3 + 1, 1, 0, 0, 0, BusinessDay::ZONE);

        return [$start->utc(), $start->addMonths(3)->utc()];
    }

    public static function previous(string $key): string
    {
        $range = self::range($key) ?? throw new InvalidArgumentException("Kunci musim tidak valid: {$key}");

        return self::key($range[0]->subSecond());
    }
}
