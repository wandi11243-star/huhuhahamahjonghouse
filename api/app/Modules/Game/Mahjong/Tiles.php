<?php

declare(strict_types=1);

namespace App\Modules\Game\Mahjong;

/**
 * Kode ubin: m karakter, p bulat, s bambu (angka 1-9), we/ws/ww/wn angin, dr/dg/dw naga,
 * f1..f8 bunga (1-4 merah, 5-8 hitam), jk joker.
 */
final class Tiles
{
    public const SUITS = ['m', 'p', 's'];

    public const WINDS = ['we', 'ws', 'ww', 'wn'];

    public const DRAGONS = ['dr', 'dg', 'dw'];

    /**
     * Semua jenis ubin bukan bunga dan bukan joker, urutan tetap.
     *
     * @return list<string>
     */
    public static function types(): array
    {
        static $types = null;
        if ($types === null) {
            $types = [];
            foreach (self::SUITS as $suit) {
                for ($n = 1; $n <= 9; $n++) {
                    $types[] = $suit.$n;
                }
            }
            $types = [...$types, ...self::WINDS, ...self::DRAGONS];
        }

        return $types;
    }

    /**
     * @return array<string, int>
     */
    public static function index(): array
    {
        static $index = null;

        return $index ??= array_flip(self::types());
    }

    public static function isSuit(string $t): bool
    {
        return strlen($t) === 2 && in_array($t[0], self::SUITS, true) && ctype_digit($t[1]);
    }

    public static function isHonor(string $t): bool
    {
        return in_array($t, self::WINDS, true) || in_array($t, self::DRAGONS, true);
    }

    public static function isTerminal(string $t): bool
    {
        return self::isSuit($t) && ($t[1] === '1' || $t[1] === '9');
    }

    public static function isFlower(string $t): bool
    {
        return strlen($t) === 2 && $t[0] === 'f' && $t[1] >= '1' && $t[1] <= '8';
    }

    /**
     * Nomor bunga 1-4 (bunga merah dan hitam berurutan sama).
     */
    public static function flowerNo(string $t): int
    {
        return (((int) $t[1] - 1) % 4) + 1;
    }
}
