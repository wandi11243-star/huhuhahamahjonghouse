<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Game\Mahjong\Scoring;

/**
 * Daftar aturan main beserta keterangannya untuk layar pemain. Angka poinnya ada di Scoring.
 */
final class RuleBook
{
    public const WIND_NAMES = ['Timur', 'Selatan', 'Barat', 'Utara'];

    /**
     * @var array<string, array{name: string, short: string, faan: bool, manual: bool, summary: string}>
     */
    private const INFO = [
        'orama108' => [
            'name' => 'Poin 108 PB ORAMA', 'short' => 'Poin 108 · min 5 poin', 'faan' => true, 'manual' => false,
            'summary' => 'Semua poin kombinasi dijumlah, minimal 5 poin untuk menang. Menang sendiri: pemenang 8× poin. Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×. Skor hanya bertambah.',
        ],
        'orama108_pemula' => [
            'name' => 'Poin 108 pemula', 'short' => 'Poin 108 · tanpa minimum', 'faan' => true, 'manual' => false,
            'summary' => 'Sama dengan Poin 108 PB ORAMA, tetapi boleh menang dengan poin berapa pun. Untuk pemain baru. Menang sendiri: pemenang 8× poin. Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×. Skor hanya bertambah.',
        ],
        'hk18' => [
            'name' => 'HK New 18 ½ pedas', 'short' => 'HK New 18 · min 3 faan', 'faan' => true, 'manual' => false,
            'summary' => 'Minimal 3 faan, maksimal 13. Poin setengah pedas: 3 faan = 8, 5 faan = 24, 13 faan = 384. Tarik sendiri: tiap pemain lain bayar 1×. Makan buangan: pembuang 2×, dua lainnya 1×. Dealer (Timur) selalu bayar dan terima 2×.',
        ],
        'chicken' => [
            'name' => 'Chicken Hand', 'short' => 'Chicken · poin tetap', 'faan' => false, 'manual' => false,
            'summary' => 'Menang dengan bentuk apa saja, faan tidak dihitung. Menang sendiri: +6 dari tiap pemain lain. Makan buangan: pembuang -6, dua pemain lain -4.',
        ],
        'manual' => [
            'name' => 'Skor bebas', 'short' => 'Skor diisi tiap pemain', 'faan' => false, 'manual' => true,
            'summary' => 'Tiap ronde semua pemain mengisi skornya sendiri dan totalnya harus nol. Untuk aturan rumah yang tidak ada di daftar.',
        ],
    ];

    public static function exists(string $key): bool
    {
        return isset(self::INFO[$key]);
    }

    /**
     * Aturan satu kunci (kunci tak dikenal jatuh ke aturan bawaan).
     *
     * @return array{key: string, name: string, short: string, faan: bool, manual: bool, summary: string, minFaan: int, maxFaan: int, hands: int, kong: array<string, int>|null, penalty: int}
     */
    public static function get(string $key): array
    {
        $key = self::exists($key) ? $key : 'orama108';

        return ['key' => $key] + self::INFO[$key] + Scoring::RULESETS[$key];
    }

    /**
     * @return list<array{key: string, name: string, short: string, faan: bool, manual: bool, summary: string, minFaan: int, maxFaan: int, hands: int, kong: array<string, int>|null, penalty: int}>
     */
    public static function all(): array
    {
        return array_map(self::get(...), array_keys(self::INFO));
    }

    public static function require(string $key): string
    {
        if (! self::exists($key)) {
            throw new DomainFail('Aturan tidak dikenal.', 422, 'validasi');
        }

        return $key;
    }
}
