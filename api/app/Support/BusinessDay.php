<?php

declare(strict_types=1);

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * Hari usaha: transaksi sebelum jam cutoff (bawaan 04.00 WIB) masuk ke hari sebelumnya,
 * jadi permainan lewat tengah malam tetap satu hari. Semua perhitungan hari ada di sini.
 */
final class BusinessDay
{
    public const ZONE = 'Asia/Jakarta';

    /**
     * Kunci hari usaha (Y-m-d) untuk satu saat.
     */
    public static function of(CarbonInterface $at, int $cutoffHour = 0): string
    {
        return CarbonImmutable::instance($at)->setTimezone(self::ZONE)->subHours($cutoffHour)->format('Y-m-d');
    }

    /**
     * Rentang [awal, akhir) satu hari usaha dalam UTC.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    public static function range(string $day, int $cutoffHour = 0): array
    {
        $start = CarbonImmutable::parse($day.' 00:00:00', self::ZONE)->addHours($cutoffHour)->utc();

        return [$start, $start->addDay()];
    }

    public static function addDays(string $day, int $days): string
    {
        return CarbonImmutable::parse($day, 'UTC')->addDays($days)->format('Y-m-d');
    }
}
