<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Game\Mahjong\Scoring;
use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Once;

/**
 * Daftar aturan main beserta keterangannya: aturan bawaan dan aturan buatan pemilik (tabel custom_rules, kunci "c{id}").
 * Angka poin dan cara bayar ada di Scoring; aturan di sini selalu lengkap sehingga bisa langsung dipakai Scoring.
 */
final class RuleBook
{
    public const WIND_NAMES = ['Timur', 'Selatan', 'Barat', 'Utara'];

    /** Nama template untuk layar pengaturan dan ringkasan aturan buatan. */
    public const COMBO_NAMES = ['orama' => 'Poin 108', 'hk' => 'HK New 18', 'none' => 'Tanpa kombinasi'];

    public const PAY_NAMES = ['orama' => 'Poin 108', 'hk' => 'HK New 18 (setengah pedas)', 'chicken' => 'Chicken Hand (poin tetap)'];

    /**
     * @var array<string, array{name: string, short: string, summary: string}>
     */
    private const INFO = [
        'orama108' => [
            'name' => 'Poin 108 PB ORAMA', 'short' => 'Poin 108 · min 5 poin',
            'summary' => 'Semua poin kombinasi dijumlah, minimal 5 poin untuk menang. Menang sendiri: pemenang 8× poin. Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×. Skor hanya bertambah.',
        ],
        'orama108_pemula' => [
            'name' => 'Poin 108 pemula', 'short' => 'Poin 108 · tanpa minimum',
            'summary' => 'Sama dengan Poin 108 PB ORAMA, tetapi boleh menang dengan poin berapa pun. Untuk pemain baru. Menang sendiri: pemenang 8× poin. Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×. Skor hanya bertambah.',
        ],
        'hk18' => [
            'name' => 'HK New 18 ½ pedas', 'short' => 'HK New 18 · min 3 faan',
            'summary' => 'Minimal 3 faan, maksimal 13. Poin setengah pedas: 3 faan = 8, 5 faan = 24, 13 faan = 384. Tarik sendiri: tiap pemain lain bayar 1×. Makan buangan: pembuang 2×, dua lainnya 1×. Dealer (Timur) selalu bayar dan terima 2×.',
        ],
        'chicken' => [
            'name' => 'Chicken Hand', 'short' => 'Chicken · poin tetap',
            'summary' => 'Menang dengan bentuk apa saja, faan tidak dihitung. Menang sendiri: +6 dari tiap pemain lain. Makan buangan: pembuang -6, dua pemain lain -4.',
        ],
        'manual' => [
            'name' => 'Skor bebas', 'short' => 'Skor diisi tiap pemain',
            'summary' => 'Tiap ronde semua pemain mengisi skornya sendiri dan totalnya harus nol. Untuk aturan rumah yang tidak ada di daftar.',
        ],
    ];

    public static function exists(string $key): bool
    {
        if (isset(self::INFO[$key])) {
            return true;
        }
        $row = self::customs()[$key] ?? null;

        return $row !== null && ! $row['archived'];
    }

    /**
     * Aturan lengkap satu kunci (kunci tak dikenal jatuh ke aturan bawaan). Aturan buatan yang diarsipkan tetap bisa dibaca
     * supaya game lama tetap tampil.
     *
     * @return array<string, mixed>
     */
    public static function get(string $key): array
    {
        if (isset(self::customs()[$key])) {
            return self::customs()[$key];
        }
        $key = isset(self::INFO[$key]) ? $key : 'orama108';
        $def = Scoring::def($key);
        if ($def['hands'] > 0) {
            $def['dealerStays'] = self::dealerOverrides()[$key] ?? $def['dealerStays'];
        }

        return self::finish(['key' => $key] + self::INFO[$key] + $def + ['custom' => false, 'archived' => false]);
    }

    /**
     * Semua aturan yang bisa dipilih: bawaan dulu, lalu buatan pemilik yang tidak diarsipkan.
     *
     * @return list<array<string, mixed>>
     */
    public static function all(): array
    {
        $out = array_map(self::get(...), array_keys(self::INFO));
        foreach (self::customs() as $r) {
            if (! $r['archived']) {
                $out[] = $r;
            }
        }

        return $out;
    }

    public static function require(string $key): string
    {
        if (! self::exists($key)) {
            throw new DomainFail('Aturan tidak dikenal.', 422, 'validasi');
        }

        return $key;
    }

    /** Dipanggil setelah aturan buatan disimpan supaya daftar di permintaan yang sama ikut baru. */
    public static function forget(): void
    {
        Once::flush();
    }

    /**
     * Aturan bawaan yang pilihan dealernya bisa diubah pemilik (skor bebas tidak punya putaran).
     *
     * @return list<string>
     */
    public static function dealerKeys(): array
    {
        return array_values(array_filter(array_keys(self::INFO), fn (string $k): bool => Scoring::def($k)['hands'] > 0));
    }

    /**
     * Pilihan dealer aturan bawaan dari pengaturan, dibaca sekali per permintaan.
     *
     * @return array<string, string>
     */
    private static function dealerOverrides(): array
    {
        return once(fn (): array => app(SettingsService::class)->ruleDealer());
    }

    /**
     * Aturan buatan dari database, dibaca sekali per permintaan.
     *
     * @return array<string, array<string, mixed>>
     */
    private static function customs(): array
    {
        return once(function (): array {
            $out = [];
            foreach (DB::table('custom_rules')->orderBy('id')->get() as $row) {
                /** @var array<string, mixed> $d */
                $d = (array) json_decode((string) $row->def, true);
                $pay = in_array($d['pay'] ?? '', ['orama', 'hk', 'chicken'], true) ? (string) $d['pay'] : 'orama';
                $combos = in_array($d['combos'] ?? '', ['orama', 'hk', 'none'], true) ? (string) $d['combos'] : 'orama';
                $key = 'c'.$row->id;
                $rule = [
                    'key' => $key, 'name' => (string) $row->name, 'short' => '', 'summary' => '',
                    'minFaan' => (int) ($d['minFaan'] ?? 0), 'maxFaan' => (int) ($d['maxFaan'] ?? 0), 'hands' => max(1, (int) ($d['hands'] ?? 4)),
                    'kong' => is_array($d['kong'] ?? null) ? ['terbuka' => (int) ($d['kong']['terbuka'] ?? 0), 'tertutup' => (int) ($d['kong']['tertutup'] ?? 0)] : null,
                    'penalty' => (int) ($d['penalty'] ?? 0), 'combos' => $combos, 'pay' => $pay,
                    'mult' => array_map('intval', (array) ($d['mult'] ?? [])) + Scoring::PAY_DEFAULTS[$pay],
                    'dealerStays' => in_array($d['dealerStays'] ?? '', ['never', 'win', 'win_or_draw'], true) ? (string) $d['dealerStays'] : 'never',
                    'values' => (array) ($d['values'] ?? []), 'off' => array_values(array_map('intval', (array) ($d['off'] ?? []))),
                    'custom' => true, 'archived' => (bool) $row->archived,
                ];
                $out[$key] = self::finish($rule);
            }

            return $out;
        });
    }

    /**
     * Melengkapi turunan yang dipakai layar: faan (pakai kombinasi), manual, satuan, dan ringkasan untuk aturan buatan.
     *
     * @param  array<string, mixed>  $r
     * @return array<string, mixed>
     */
    private static function finish(array $r): array
    {
        $r['faan'] = $r['combos'] !== 'none';
        $r['manual'] = $r['pay'] === 'manual';
        $r['unit'] = $r['combos'] === 'hk' ? 'faan' : 'poin';
        if ($r['custom']) {
            $unit = $r['unit'];
            $r['short'] = 'Buatan sendiri · '.($r['faan'] ? ($r['minFaan'] > 0 ? "min {$r['minFaan']} {$unit}" : 'tanpa minimum') : 'poin tetap');
            $r['summary'] = self::describe($r);
        } elseif ($r['hands'] > 0) {
            $r['summary'] .= ' '.self::dealerText($r);
        }

        return $r;
    }

    /**
     * Ringkasan aturan buatan dalam satu paragraf, disusun dari angka-angkanya.
     *
     * @param  array<string, mixed>  $r
     */
    private static function describe(array $r): string
    {
        $m = $r['mult'];
        $u = $r['unit'];
        $parts = [];
        $parts[] = $r['faan']
            ? 'Kombinasi '.self::COMBO_NAMES[$r['combos']].($r['minFaan'] > 0 ? ", minimal {$r['minFaan']} {$u} untuk menang" : ', boleh menang dengan poin berapa pun')
                .($r['maxFaan'] > 0 ? ", paling banyak {$r['maxFaan']} {$u} dihitung" : '').'.'
            : 'Menang dengan bentuk apa saja, kombinasi tidak dihitung.';
        $parts[] = match ($r['pay']) {
            'hk' => "Bayar cara HK setengah pedas: tarik sendiri tiap pemain lain bayar 1×, makan buangan pembuang {$m['from']}×, dealer bayar dan terima {$m['dealer']}×.",
            'chicken' => "Poin tetap: menang sendiri +{$m['self']} dari tiap pemain lain; makan buangan pembuang -{$m['from']}, dua pemain lain -{$m['other']}.",
            default => "Menang sendiri: pemenang {$m['self']}× poin. Makan buangan: pemenang {$m['win']}×, pembuang 0, dua pemain lain {$m['other']}×.",
        };
        if ($r['kong'] !== null) {
            $parts[] = "Kong terbuka +{$r['kong']['terbuka']}, kong tertutup +{$r['kong']['tertutup']}.";
        }
        if ($r['penalty'] > 0) {
            $parts[] = "Penalti: setiap pemain lain +{$r['penalty']}.";
        }
        $parts[] = self::dealerText($r);

        return implode(' ', $parts);
    }

    /**
     * @param  array<string, mixed>  $r
     */
    private static function dealerText(array $r): string
    {
        return "Satu putaran angin {$r['hands']} ".($r['dealerStays'] === 'never' ? 'hand; dealer selalu pindah.' : 'giliran dealer; dealer tetap bila '.($r['dealerStays'] === 'win' ? 'dealer menang.' : 'dealer menang atau seri.'));
    }
}
