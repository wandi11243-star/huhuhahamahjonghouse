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
        8 => ['name' => 'Seragam Lengkap', 'v' => 25, 'vj' => 15, 'x' => [26]],
        9 => ['name' => 'Tiga Surat Besar', 'v' => 30, 'vj' => 20, 'x' => [20, 21, 26]],
        10 => ['name' => 'Semua Angin dan Surat', 'v' => 30, 'vj' => 20, 'x' => [2, 20, 21, 22, 23, 26]],
        11 => ['name' => 'Semua Terminal', 'v' => 30, 'vj' => 20, 'x' => [26]],
        12 => ['name' => 'Empat Angin Kecil', 'v' => 35, 'vj' => 25, 'x' => [22, 23, 26]],
        13 => ['name' => 'Empat Angin Besar', 'v' => 40, 'vj' => 30, 'x' => [2, 22, 23, 26]],
        14 => ['name' => '13 Pusaka', 'v' => 40, 'vj' => 30, 'x' => [5, 26]],
        15 => ['name' => '9 Pintu', 'v' => 40, 'vj' => 30, 'x' => [8, 26]],
        16 => ['name' => 'Semua Kuartet', 'v' => 50, 'vj' => 40, 'x' => [2, 26]],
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
        27 => ['name' => 'Pasangan Joker', 'v' => 10, 'x' => [24]],
        28 => ['name' => 'Trio Joker', 'v' => 20],
        29 => ['name' => '4 Joker', 'v' => 10, 'x' => [25]],
        30 => ['name' => 'Bunga Merah', 'v' => 1, 'per' => true],
        31 => ['name' => 'Bunga Sesuai Kursi', 'v' => 1, 'per' => true],
        32 => ['name' => '4 Bunga Hitam', 'v' => 3, 'x' => [31]],
        33 => ['name' => '4 Bunga Merah', 'v' => 7, 'x' => [30, 31]],
        34 => ['name' => '8 Bunga Lengkap', 'v' => 10, 'x' => [30, 31, 32, 33]],
        35 => ['name' => 'Tanpa Bunga, Surat, dan Angin', 'v' => 2],
    ];

    /** Tangan Poin 108 yang pasti tertutup: Tujuh Pasangan, 13 Pusaka, 9 Pintu. */
    private const CLOSED_HANDS = [7, 14, 15];

    /**
     * Combo HK New 18 (id 101 ke atas, supaya tidak bentrok dengan combo ORAMA di hand lama).
     * win: hanya sah untuk tarik sendiri (zimo) atau makan buangan (buang). seat: hanya untuk dealer / bukan dealer.
     * Sumber: panduan aturan venue di huhu.tilerank.id (HK New 18 setengah pedas).
     *
     * @var array<int, array{name: string, v: int, x?: list<int>, win?: 'zimo'|'buang', seat?: 'dealer'|'other'}>
     */
    public const HK_COMBOS = [
        101 => ['name' => 'Semua Chi', 'v' => 1],
        102 => ['name' => 'Semua Pong', 'v' => 3],
        103 => ['name' => 'Satu warna campur', 'v' => 3],
        104 => ['name' => 'Satu warna', 'v' => 7, 'x' => [103]],
        105 => ['name' => 'Semua 1, 9 + Angin/Naga', 'v' => 1],
        106 => ['name' => 'Tiga Naga kecil', 'v' => 5, 'x' => [141, 142, 143]],
        107 => ['name' => 'Tiga Naga besar', 'v' => 8, 'x' => [106, 141, 142, 143]],
        108 => ['name' => 'Empat Angin kecil', 'v' => 10],
        109 => ['name' => 'Tujuh pasang', 'v' => 4, 'x' => [124, 154]],
        110 => ['name' => 'Semua Hijau', 'v' => 10, 'x' => [103, 104]],
        111 => ['name' => 'Naga Hijau', 'v' => 13, 'x' => [103, 104, 142]],
        112 => ['name' => 'Naga Merah', 'v' => 13, 'x' => [103, 104, 141]],
        113 => ['name' => 'Naga Putih', 'v' => 13, 'x' => [103, 104, 143]],
        114 => ['name' => 'Semua Angin & Naga', 'v' => 10, 'x' => [102]],
        115 => ['name' => 'Semua 1 & 9', 'v' => 18, 'x' => [102, 139]],
        116 => ['name' => 'Sembilan gerbang', 'v' => 15, 'x' => [124, 154]],
        117 => ['name' => 'Empat Angin besar', 'v' => 15, 'x' => [108]],
        118 => ['name' => 'Semua Kong', 'v' => 12],
        119 => ['name' => 'Tiga belas yatim', 'v' => 13, 'x' => [124, 154]],
        120 => ['name' => 'Semua Angka 2–8', 'v' => 1],
        121 => ['name' => 'Kurang Satu Jenis', 'v' => 1],
        122 => ['name' => 'Pasangan 2/5/8', 'v' => 1],
        123 => ['name' => 'Tunggu Satu Ubin', 'v' => 1],
        124 => ['name' => 'Tertutup & Tarik Sendiri', 'v' => 3, 'x' => [153, 154], 'win' => 'zimo'],
        125 => ['name' => 'Lima Jenis Lengkap', 'v' => 1],
        126 => ['name' => 'Chi Kembar', 'v' => 1],
        127 => ['name' => 'Empat Jadi Satu', 'v' => 1],
        128 => ['name' => 'Chi 1-2-3 & 7-8-9', 'v' => 1],
        129 => ['name' => 'Pong 1 & 9', 'v' => 1],
        130 => ['name' => 'Semua dari Buangan', 'v' => 2, 'win' => 'buang'],
        131 => ['name' => 'Tiga Pong Tertutup', 'v' => 2],
        132 => ['name' => 'Tiga Pong Berurutan', 'v' => 2],
        133 => ['name' => 'Naga Lurus 1–9', 'v' => 3, 'x' => [128]],
        134 => ['name' => 'Chi Tiga Jenis', 'v' => 3],
        135 => ['name' => 'Pong Tiga Jenis', 'v' => 3],
        136 => ['name' => 'Empat Pong Berurutan', 'v' => 8, 'x' => [132]],
        137 => ['name' => 'Dua Pasang Chi Kembar', 'v' => 10, 'x' => [126]],
        138 => ['name' => '1, 9 atau Angin/Naga di Tiap Set', 'v' => 3],
        139 => ['name' => '1 atau 9 di Tiap Set', 'v' => 5],
        140 => ['name' => 'Semua Pong Tertutup', 'v' => 10, 'x' => [124, 154]],
        141 => ['name' => 'Pong Naga Merah', 'v' => 1],
        142 => ['name' => 'Pong Naga Hijau', 'v' => 1],
        143 => ['name' => 'Pong Naga Putih', 'v' => 1],
        144 => ['name' => 'Pong angin kursi', 'v' => 1],
        145 => ['name' => 'Pong angin putaran', 'v' => 1],
        146 => ['name' => 'Tanpa bunga', 'v' => 1],
        147 => ['name' => 'Bunga sendiri', 'v' => 1],
        148 => ['name' => 'Musim sendiri', 'v' => 1],
        149 => ['name' => 'Satu set bunga', 'v' => 2, 'x' => [147]],
        150 => ['name' => 'Satu set musim', 'v' => 2, 'x' => [148]],
        151 => ['name' => 'Tujuh Bunga', 'v' => 3],
        152 => ['name' => 'Semua 8 Bunga & Musim', 'v' => 8, 'x' => [147, 148, 149, 150]],
        153 => ['name' => 'Tarik sendiri', 'v' => 1, 'win' => 'zimo'],
        154 => ['name' => 'Semua di tangan', 'v' => 1],
        155 => ['name' => 'Rampok kong', 'v' => 1, 'win' => 'buang'],
        156 => ['name' => 'Ubin terakhir dinding', 'v' => 1],
        157 => ['name' => 'Menang dari tangan awal', 'v' => 10, 'win' => 'zimo', 'seat' => 'dealer'],
        158 => ['name' => 'Menang di giliran pertama', 'v' => 10, 'win' => 'buang', 'seat' => 'other'],
        159 => ['name' => 'Menang buangan putaran pertama', 'v' => 10, 'x' => [158], 'win' => 'buang', 'seat' => 'other'],
        160 => ['name' => 'Menang dari ganti kong', 'v' => 2, 'win' => 'zimo'],
        161 => ['name' => 'Menang dari ganti bunga', 'v' => 1, 'win' => 'zimo'],
        162 => ['name' => 'Kong dobel', 'v' => 5, 'x' => [160], 'win' => 'zimo'],
    ];

    /** Tarik sendiri di HK New 18, ditambahkan otomatis saat menang tarik sendiri. */
    public const HK_SELF_DRAW = 153;

    /** Poin setengah pedas per faan (indeks = faan, 0 sampai 13). */
    public const HK_HALF_SPICY = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384];

    /**
     * Tabel poin HK per faan (indeks = faan, 0 sampai 13). half = setengah pedas (bawaan venue),
     * full = full pedas (selalu dua kali lipat), plain = biasa (1 faan = 1 poin).
     */
    public const HK_TABLES = [
        'half' => self::HK_HALF_SPICY,
        'full' => [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192],
        'plain' => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    ];

    /**
     * Aturan main bawaan. Satu aturan = daftar kombinasi (combos) + cara bayar (pay) + angka-angka dasarnya.
     * Aturan buatan pemilik memakai bentuk yang sama (lihat RuleBook), jadi semua hitungan di bawah menerima keduanya.
     * maxFaan 0 berarti tanpa batas. dealerStays: never = dealer selalu pindah, win = tetap bila dealer menang,
     * win_or_draw = tetap bila dealer menang atau seri.
     * table: tabel poin HK (lihat HK_TABLES), atau custom dengan points = poin untuk 0 sampai 13 faan. start: saldo awal tiap pemain (0 = skor mulai dari nol).
     * combos entry = poin tangan diisi langsung oleh wasit, tanpa daftar kombinasi.
     *
     * @var array<string, array{minFaan: int, maxFaan: int, hands: int, kong: array<string, int>|null, penalty: int, combos: string, pay: string, mult: array<string, int>, dealerStays: string, values: array<int, array{v: int, vj?: int}>, off: list<int>, table?: string, start?: int}>
     */
    public const RULESETS = [
        'orama108' => ['minFaan' => 5, 'maxFaan' => 0, 'hands' => 4, 'kong' => ['terbuka' => 3, 'tertutup' => 6], 'penalty' => 5,
            'combos' => 'orama', 'pay' => 'orama', 'mult' => self::PAY_DEFAULTS['orama'], 'dealerStays' => 'win', 'values' => [], 'off' => []],
        'orama108_pemula' => ['minFaan' => 0, 'maxFaan' => 0, 'hands' => 4, 'kong' => ['terbuka' => 3, 'tertutup' => 6], 'penalty' => 5,
            'combos' => 'orama', 'pay' => 'orama', 'mult' => self::PAY_DEFAULTS['orama'], 'dealerStays' => 'win', 'values' => [], 'off' => []],
        'hk18' => ['minFaan' => 3, 'maxFaan' => 13, 'hands' => 4, 'kong' => null, 'penalty' => 0,
            'combos' => 'hk', 'pay' => 'hk', 'mult' => self::PAY_DEFAULTS['hk'], 'dealerStays' => 'never', 'values' => [], 'off' => [], 'table' => 'half'],
        'hk18_biasa' => ['minFaan' => 3, 'maxFaan' => 13, 'hands' => 4, 'kong' => null, 'penalty' => 0,
            'combos' => 'hk', 'pay' => 'hk', 'mult' => self::PAY_DEFAULTS['hk'], 'dealerStays' => 'never', 'values' => [], 'off' => [], 'table' => 'plain'],
        'hk18_full' => ['minFaan' => 3, 'maxFaan' => 13, 'hands' => 4, 'kong' => null, 'penalty' => 0,
            'combos' => 'hk', 'pay' => 'hk', 'mult' => self::PAY_DEFAULTS['hk'], 'dealerStays' => 'never', 'values' => [], 'off' => [], 'table' => 'full'],
        'tarkam_letra' => ['minFaan' => 0, 'maxFaan' => 0, 'hands' => 4, 'kong' => ['terbuka' => 1, 'tertutup' => 2], 'penalty' => 5,
            'combos' => 'entry', 'pay' => 'saldo', 'mult' => self::PAY_DEFAULTS['saldo'], 'dealerStays' => 'never', 'values' => [], 'off' => [], 'start' => 200],
        'chicken' => ['minFaan' => 0, 'maxFaan' => 0, 'hands' => 8, 'kong' => null, 'penalty' => 0,
            'combos' => 'none', 'pay' => 'chicken', 'mult' => self::PAY_DEFAULTS['chicken'], 'dealerStays' => 'never', 'values' => [], 'off' => []],
        'manual' => ['minFaan' => 0, 'maxFaan' => 0, 'hands' => 0, 'kong' => null, 'penalty' => 0,
            'combos' => 'none', 'pay' => 'manual', 'mult' => [], 'dealerStays' => 'never', 'values' => [], 'off' => []],
    ];

    /**
     * Pengali bawaan tiap cara bayar.
     * orama: pemenang tarik sendiri self× poin, makan buangan win× poin, dua pemain lain other× poin, pembuang 0.
     * hk: tabel setengah pedas; pembuang bayar from×, dealer bayar/terima dealer×.
     * chicken: poin tetap; tarik sendiri tiap pemain lain bayar self, makan buangan pembuang from dan lainnya other.
     * saldo: yang kalah benar-benar bayar poin tangan; tarik sendiri tiap pemain lain self×, makan buangan pembuang from× dan lainnya other×.
     * Kong dan penalti di cara bayar saldo juga dibayar lawan (jumlah meja tetap).
     */
    public const PAY_DEFAULTS = [
        'orama' => ['self' => 8, 'win' => 6, 'other' => 1],
        'hk' => ['from' => 2, 'dealer' => 2],
        'chicken' => ['self' => 6, 'from' => 6, 'other' => 4],
        'saldo' => ['self' => 1, 'from' => 2, 'other' => 1],
    ];

    /**
     * Tabel poin HK milik aturan ini (setengah pedas bila tidak disebut).
     *
     * @param  string|array<string, mixed>  $rule
     * @return list<int>
     */
    public static function hkTable(string|array $rule): array
    {
        $def = self::def($rule);
        // Tabel sendiri buatan pemilik: poin untuk 0 sampai 13 faan.
        if (($def['table'] ?? '') === 'custom' && is_array($def['points'] ?? null) && count($def['points']) === 14) {
            return array_values(array_map('intval', $def['points']));
        }

        return self::HK_TABLES[(string) ($def['table'] ?? 'half')] ?? self::HK_HALF_SPICY;
    }

    /**
     * Aturan lengkap dari kunci bawaan, atau aturan yang sudah lengkap (dari RuleBook) dipakai apa adanya.
     *
     * @param  string|array<string, mixed>  $rule
     * @return array<string, mixed>
     */
    public static function def(string|array $rule): array
    {
        if (is_array($rule)) {
            return $rule;
        }
        $key = isset(self::RULESETS[$rule]) ? $rule : 'orama108';

        return ['key' => $key] + self::RULESETS[$key];
    }

    /**
     * Daftar combo milik satu aturan, sudah memakai nilai ubahan dan tanpa combo yang dimatikan.
     *
     * @param  string|array<string, mixed>  $rule
     * @return array<int, array{name: string, v: int, vj?: int, per?: bool, x?: list<int>, win?: 'zimo'|'buang', seat?: 'dealer'|'other'}>
     */
    public static function combosFor(string|array $rule): array
    {
        $d = self::def($rule);
        $catalog = match ($d['combos']) {
            'hk' => self::HK_COMBOS,
            'orama' => self::COMBOS,
            default => [],
        };
        foreach ($d['patterns'] ?? [] as $pattern) {
            $catalog[(int) $pattern['id']] = ['name' => (string) $pattern['name'], 'v' => (int) $pattern['v']];
        }
        foreach ((array) ($d['values'] ?? []) as $id => $val) {
            if (isset($catalog[(int) $id])) {
                $catalog[(int) $id]['v'] = (int) ($val['v'] ?? $catalog[(int) $id]['v']);
                if (isset($catalog[(int) $id]['vj']) && isset($val['vj'])) {
                    $catalog[(int) $id]['vj'] = (int) $val['vj'];
                }
            }
        }
        foreach ((array) ($d['off'] ?? []) as $id) {
            unset($catalog[(int) $id]);
        }

        return $catalog;
    }

    /**
     * Aturan berdaftar kombinasi Poin 108 (bisa dicatat dengan ketuk ubin, ada kong dan penalti bawaan).
     *
     * @param  string|array<string, mixed>  $rule
     */
    public static function isOrama(string|array $rule): bool
    {
        return self::def($rule)['combos'] === 'orama';
    }

    /**
     * Combo pilihan Poin 108 yang dilengkapi cara menangnya. Tujuh Pasangan, 13 Pusaka, dan 9 Pintu pasti tertutup.
     * Tangan tertutup yang menang sendiri menjadi Menang dari Dinding Seluruhnya.
     *
     * @param  array<int, int>  $picks
     * @return array<int, int>
     */
    public static function withWinType(array $picks, bool $selfDrawn): array
    {
        $closed = ! empty($picks[18]) || ! empty($picks[19]);
        foreach (self::CLOSED_HANDS as $id) {
            $closed = $closed || ! empty($picks[$id]);
        }
        unset($picks[17], $picks[18], $picks[19]);
        if ($closed) {
            $picks[$selfDrawn ? 19 : 18] = 1;
        } elseif ($selfDrawn) {
            $picks[17] = 1;
        }

        return $picks;
    }

    /**
     * Faan yang dipakai untuk skor: dipotong di batas aturan bila ada. Cara bayar HK selalu berhenti di 13 (ujung tabel).
     *
     * @param  string|array<string, mixed>  $rule
     */
    public static function capFaan(string|array $rule, int $faan): int
    {
        $d = self::def($rule);
        $max = (int) ($d['maxFaan'] ?? 0);
        if ($d['pay'] === 'hk') {
            $top = count(self::hkTable($d)) - 1;
            $max = $max > 0 ? min($max, $top) : $top;
        }

        return $max > 0 ? min($faan, $max) : $faan;
    }

    /**
     * Perpindahan skor satu hand menang. Hasil: 4 angka, satu per kursi.
     * $dealer hanya dipakai cara bayar yang melipatgandakan dealer (HK).
     *
     * @param  string|array<string, mixed>  $rule
     * @return list<int>
     */
    public static function handScores(string|array $rule, int $winner, ?int $from, int $faan, int $players = 4, ?int $dealer = null): array
    {
        $out = [0, 0, 0, 0];
        $d = self::def($rule);
        $m = (array) ($d['mult'] ?? []) + (self::PAY_DEFAULTS[$d['pay']] ?? []);

        if ($d['pay'] === 'hk') {
            $base = self::hkTable($d)[max(0, self::capFaan($d, $faan))];
            for ($i = 0; $i < $players && $i < 4; $i++) {
                if ($i === $winner) {
                    continue;
                }
                $times = ($from !== null && $i === $from ? (int) $m['from'] : 1) * ($i === $dealer || $winner === $dealer ? (int) $m['dealer'] : 1);
                $out[$i] = -$base * $times;
                $out[$winner] += $base * $times;
            }
        } elseif ($d['pay'] === 'orama') {
            if ($from === null) {
                $out[$winner] = (int) $m['self'] * $faan;
            } else {
                $out[$winner] = (int) $m['win'] * $faan;
                for ($i = 0; $i < 4; $i++) {
                    if ($i !== $winner && $i !== $from && $i < $players) {
                        $out[$i] = (int) $m['other'] * $faan;
                    }
                }
            }
        } elseif ($d['pay'] === 'saldo') {
            for ($i = 0; $i < $players && $i < 4; $i++) {
                if ($i === $winner) {
                    continue;
                }
                $times = $from === null ? (int) $m['self'] : ($i === $from ? (int) $m['from'] : (int) $m['other']);
                $out[$i] = -$faan * $times;
                $out[$winner] += $faan * $times;
            }
        } elseif ($d['pay'] === 'chicken') {
            $others = array_values(array_filter([0, 1, 2, 3], fn (int $i): bool => $i !== $winner && $i < $players));
            if ($from === null) {
                foreach ($others as $i) {
                    $out[$i] = -(int) $m['self'];
                }
                $out[$winner] = (int) $m['self'] * count($others);
            } else {
                foreach ($others as $i) {
                    $out[$i] = $i === $from ? -(int) $m['from'] : -(int) $m['other'];
                }
                $out[$winner] = -array_sum(array_map(fn (int $i): int => $out[$i], $others));
            }
        }

        return $out;
    }

    /**
     * @param  string|array<string, mixed>  $rule
     * @return list<int>
     */
    public static function kongScores(string|array $rule, int $seat, string $kind, int $players = 4): array
    {
        $out = [0, 0, 0, 0];
        $d = self::def($rule);
        $kong = $d['kong'] ?? null;
        if ($kong === null) {
            return $out;
        }
        $v = (int) ($kong[$kind] ?? 0);
        if ($d['pay'] !== 'saldo') {
            $out[$seat] = $v;

            return $out;
        }
        // Cara bayar saldo: tiap lawan membayar nilai kong.
        for ($i = 0; $i < $players && $i < 4; $i++) {
            if ($i !== $seat) {
                $out[$i] = -$v;
                $out[$seat] += $v;
            }
        }

        return $out;
    }

    /**
     * @param  string|array<string, mixed>  $rule
     * @return list<int>
     */
    public static function penaltyScores(string|array $rule, int $seat, int $players = 4): array
    {
        $out = [0, 0, 0, 0];
        $d = self::def($rule);
        $penalty = (int) ($d['penalty'] ?? 0);
        if ($penalty > 0) {
            for ($i = 0; $i < $players; $i++) {
                if ($i !== $seat) {
                    $out[$i] = $penalty;
                    // Cara bayar saldo: pelaku membayar semua yang diterima lawan.
                    if ($d['pay'] === 'saldo') {
                        $out[$seat] -= $penalty;
                    }
                }
            }
        }

        return $out;
    }

    /**
     * Hitung poin dari daftar kombinasi yang dipilih. $picks: id kombinasi => jumlah.
     * Combo milik aturan lain diabaikan. Faan yang dikembalikan adalah jumlah mentah (batas dipasang lewat capFaan).
     *
     * @param  array<int, int>  $picks
     * @param  string|array<string, mixed>  $rule
     * @return array{lines: list<array{id: int, name: string, n: int, points: int}>, faan: int, dropped: list<int>}
     */
    public static function scoreCombos(array $picks, int $jokers = 0, string|array $rule = 'orama108'): array
    {
        $catalog = self::combosFor($rule);
        $ids = [];
        foreach ($picks as $id => $count) {
            if ($count > 0 && isset($catalog[$id])) {
                $ids[] = (int) $id;
            }
        }
        sort($ids);

        $blocked = [];
        foreach ($ids as $id) {
            foreach ($catalog[$id]['x'] ?? [] as $x) {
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
            $combo = $catalog[$id];
            $unit = isset($combo['vj']) && $jokers > 0 ? $combo['vj'] : $combo['v'];
            $n = ($combo['per'] ?? false) ? $picks[$id] : 1;
            if ($id === 25) {
                // Joker yang jadi pasangan atau trio joker tidak dapat poin Setiap Joker lagi.
                $used = (in_array(27, $ids, true) ? 2 : 0) + (in_array(28, $ids, true) ? 3 : 0);
                $n = min($n, max($jokers, $n) - $used);
                if ($n <= 0) {
                    $dropped[] = $id;

                    continue;
                }
            }
            $lines[] = ['id' => $id, 'name' => $combo['name'], 'n' => $n, 'points' => $unit * $n];
        }

        return ['lines' => $lines, 'faan' => array_sum(array_column($lines, 'points')), 'dropped' => $dropped];
    }

    /**
     * Tangan instan tanpa susunan: '4joker' atau '8bunga'.
     *
     * @param  string|array<string, mixed>  $rule
     * @return array{lines: list<array{id: int, name: string, n: int, points: int}>, faan: int, dropped: list<int>}
     */
    public static function instantHand(string $kind, string|array $rule = 'orama108'): array
    {
        return self::scoreCombos($kind === '4joker' ? [29 => 1] : [34 => 1], 0, $rule);
    }
}
