<?php

declare(strict_types=1);

namespace App\Modules\Game\Mahjong;

/**
 * Poin kombinasi dan perpindahan skor per hand. Aturan bawaan: Poin 108 PB ORAMA.
 * Skor hanya untuk peringkat, tidak pernah berupa uang.
 */
final class Scoring
{
    /**
     * Daftar kombinasi: v nilai, vj nilai bila ada joker, per = dihitung per unit, x = kombinasi yang digugurkan.
     *
     * @var array<int, array{name: string, v: int, vj?: int, per?: bool, x?: list<int>}>
     */
    public const COMBOS = [
        1 => ['name' => '4 Deret Urut', 'v' => 2],
        2 => ['name' => '4 Trio', 'v' => 3],
        3 => ['name' => 'Setengah Seragam', 'v' => 3],
        4 => ['name' => 'Urutan Lengkap', 'v' => 3],
        5 => ['name' => 'Campuran Terminal', 'v' => 3],
        6 => ['name' => 'Tiga Surat Kecil', 'v' => 3],
        7 => ['name' => 'Tujuh Pasangan', 'v' => 20, 'vj' => 10, 'x' => [24, 26]],
        8 => ['name' => 'Seragam Lengkap', 'v' => 25, 'vj' => 15],
        9 => ['name' => 'Tiga Surat Besar', 'v' => 30, 'vj' => 20, 'x' => [20, 21]],
        10 => ['name' => 'Semua Angin dan Surat', 'v' => 30, 'vj' => 20, 'x' => [2, 20, 21, 22, 23]],
        11 => ['name' => 'Semua Terminal', 'v' => 30, 'vj' => 20],
        12 => ['name' => 'Empat Angin Kecil', 'v' => 35, 'vj' => 25, 'x' => [22, 23]],
        13 => ['name' => 'Empat Angin Besar', 'v' => 40, 'vj' => 30, 'x' => [2, 22, 23]],
        14 => ['name' => '13 Pusaka', 'v' => 40, 'vj' => 30],
        15 => ['name' => '9 Pintu', 'v' => 40, 'vj' => 30, 'x' => [8]],
        16 => ['name' => 'Semua Kuartet', 'v' => 50, 'vj' => 40, 'x' => [2]],
        17 => ['name' => 'Menang Sendiri', 'v' => 1],
        18 => ['name' => 'Tangan Tertutup', 'v' => 1],
        19 => ['name' => 'Menang dari Dinding Seluruhnya', 'v' => 3, 'x' => [17, 18]],
        20 => ['name' => 'Trio Naga Merah', 'v' => 2],
        21 => ['name' => 'Trio Naga Putih atau Hijau', 'v' => 1, 'per' => true],
        22 => ['name' => 'Trio Angin Meja', 'v' => 1],
        23 => ['name' => 'Trio Angin Duduk', 'v' => 1],
        24 => ['name' => 'Pasangan 2 atau 8', 'v' => 1],
        25 => ['name' => 'Setiap Joker', 'v' => 1, 'per' => true],
        26 => ['name' => 'Tanpa Joker', 'v' => 2],
        27 => ['name' => 'Pasangan Joker', 'v' => 10, 'x' => [24, 25]],
        28 => ['name' => 'Trio Joker', 'v' => 20, 'x' => [25]],
        29 => ['name' => '4 Joker', 'v' => 10, 'x' => [25]],
        30 => ['name' => 'Bunga Merah', 'v' => 1, 'per' => true],
        31 => ['name' => 'Bunga Sesuai Kursi', 'v' => 1, 'per' => true],
        32 => ['name' => '4 Bunga Hitam', 'v' => 3, 'x' => [31]],
        33 => ['name' => '4 Bunga Merah', 'v' => 7, 'x' => [30, 31]],
        34 => ['name' => '8 Bunga Lengkap', 'v' => 10, 'x' => [30, 31, 32, 33]],
        35 => ['name' => 'Tanpa Bunga, Surat, dan Angin', 'v' => 2],
    ];

    /**
     * Aturan main yang tersedia.
     *
     * @var array<string, array{minFaan: int, hands: int, kong: array<string, int>|null, penalty: int}>
     */
    public const RULESETS = [
        'orama108' => ['minFaan' => 5, 'hands' => 8, 'kong' => ['terbuka' => 3, 'tertutup' => 6], 'penalty' => 5],
        'chicken' => ['minFaan' => 0, 'hands' => 8, 'kong' => null, 'penalty' => 0],
        'manual' => ['minFaan' => 0, 'hands' => 0, 'kong' => null, 'penalty' => 0],
    ];

    /**
     * Perpindahan skor satu hand menang. Hasil: 4 angka, satu per kursi.
     *
     * @return list<int>
     */
    public static function handScores(string $rule, int $winner, ?int $from, int $faan, int $players = 4): array
    {
        $out = [0, 0, 0, 0];
        $key = isset(self::RULESETS[$rule]) ? $rule : 'orama108';

        if ($key === 'orama108') {
            if ($from === null) {
                $out[$winner] = 8 * $faan;
            } else {
                $out[$winner] = 6 * $faan;
                for ($i = 0; $i < 4; $i++) {
                    if ($i !== $winner && $i !== $from && $i < $players) {
                        $out[$i] = $faan;
                    }
                }
            }
        } elseif ($key === 'chicken') {
            $others = array_values(array_filter([0, 1, 2, 3], fn (int $i): bool => $i !== $winner && $i < $players));
            if ($from === null) {
                foreach ($others as $i) {
                    $out[$i] = -6;
                }
                $out[$winner] = 6 * count($others);
            } else {
                foreach ($others as $i) {
                    $out[$i] = $i === $from ? -6 : -4;
                }
                $out[$winner] = -array_sum(array_map(fn (int $i): int => $out[$i], $others));
            }
        }

        return $out;
    }

    /**
     * @return list<int>
     */
    public static function kongScores(string $rule, int $seat, string $kind): array
    {
        $out = [0, 0, 0, 0];
        $kong = self::RULESETS[$rule]['kong'] ?? null;
        if ($kong !== null) {
            $out[$seat] = $kong[$kind] ?? 0;
        }

        return $out;
    }

    /**
     * @return list<int>
     */
    public static function penaltyScores(string $rule, int $seat, int $players = 4): array
    {
        $out = [0, 0, 0, 0];
        $penalty = self::RULESETS[$rule]['penalty'] ?? 0;
        if ($penalty > 0) {
            for ($i = 0; $i < $players; $i++) {
                if ($i !== $seat) {
                    $out[$i] = $penalty;
                }
            }
        }

        return $out;
    }

    /**
     * Hitung poin dari daftar kombinasi yang dipilih. $picks: id kombinasi => jumlah.
     *
     * @param  array<int, int>  $picks
     * @return array{lines: list<array{id: int, name: string, n: int, points: int}>, faan: int, dropped: list<int>}
     */
    public static function scoreCombos(array $picks, int $jokers = 0): array
    {
        $ids = [];
        foreach ($picks as $id => $count) {
            if ($count > 0 && isset(self::COMBOS[$id])) {
                $ids[] = (int) $id;
            }
        }
        sort($ids);

        $blocked = [];
        foreach ($ids as $id) {
            foreach (self::COMBOS[$id]['x'] ?? [] as $x) {
                $blocked[$x] = true;
            }
        }

        $lines = [];
        $dropped = [];
        foreach ($ids as $id) {
            if (isset($blocked[$id])) {
                $dropped[] = $id;

                continue;
            }
            $combo = self::COMBOS[$id];
            $unit = isset($combo['vj']) && $jokers > 0 ? $combo['vj'] : $combo['v'];
            $n = ($combo['per'] ?? false) ? $picks[$id] : 1;
            $lines[] = ['id' => $id, 'name' => $combo['name'], 'n' => $n, 'points' => $unit * $n];
        }

        return ['lines' => $lines, 'faan' => array_sum(array_column($lines, 'points')), 'dropped' => $dropped];
    }

    /**
     * Tangan instan tanpa susunan: '4joker' atau '8bunga'.
     *
     * @return array{lines: list<array{id: int, name: string, n: int, points: int}>, faan: int, dropped: list<int>}
     */
    public static function instantHand(string $kind): array
    {
        return self::scoreCombos($kind === '4joker' ? [29 => 1] : [34 => 1]);
    }
}
