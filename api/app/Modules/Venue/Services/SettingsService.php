<?php

declare(strict_types=1);

namespace App\Modules\Venue\Services;

use App\Modules\Game\Services\RuleBook;
use App\Support\BusinessDay;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Once;

/**
 * Pengaturan venue (tabel settings). Nilai tersimpan sebagai teks; kunci numerik dikembalikan sebagai angka.
 * Hasil di-cache selama satu request dan dibuang setiap kali ada yang diubah.
 */
class SettingsService
{
    /**
     * Nilai bawaan setiap pengaturan. Dipakai seeder untuk mengisi tabel, dan dipakai sebagai cadangan saat baca:
     * database lama yang belum punya kunci baru tetap jalan tanpa perlu di-seed ulang.
     *
     * @var array<string, string>
     */
    public const DEFAULTS = [
        'venue_name' => 'Huhuhaha Mahjong House', 'venue_tagline' => 'Mahjong, wedang, dan teman lama',
        'venue_address' => '', 'venue_logo' => '', 'venue_whatsapp' => '',
        'bill_block' => '1', 'min_rent_min' => '60', 'grace_min' => '0', 'alarm_min' => '10', 'tax_pct' => '0',
        'max_discount_pct' => '50', 'kasir_discount_pct' => '10',
        'game_ruleset' => 'orama108', 'big_hand_faan' => '30', 'min_games_season' => '10', 'beginner_max' => '30',
        'check_min_hands' => '40', 'check_win_pct' => '45',
        'prize_1' => 'Trofi Juara Musim', 'prize_2' => 'Medali perak dan kaus Huhu Haha', 'prize_3' => 'Medali perunggu',
        'qris_image' => '',
        'day_cutoff' => '4', 'open_hours' => '14',
        'receipt_footer' => 'Terima kasih. Tempat ini untuk bermain tanpa taruhan.', 'receipt_width' => '58',
        'print_kitchen' => '0', 'receipt_copies' => '1',
        'qris_mdr_pct' => '0.3', 'qris_mdr_free_upto' => '500000', 'edc_fee_pct' => '1',
        'deposit_max' => '2000000', 'deposit_min_topup' => '50000', 'deposit_bonus_from' => '500000', 'deposit_bonus_pct' => '10',
        'points_per_rp' => '10000', 'points_on_partner' => '0', 'points_visit' => '2', 'points_per_hour' => '1', 'points_per_game' => '0',
        'tier_window_days' => '90', 'tier_silver_spend' => '1000000', 'tier_gold_spend' => '3000000',
        'tier_silver_disc' => '5', 'tier_gold_disc' => '10',
        'guest_start' => '1', 'guest_order' => '1', 'kitchen_late_min' => '15', 'queue_public' => '0', 'reserve_dp' => '50000', 'tv_seconds' => '15', 'tv_theme' => 'klasik', 'tv_rotate' => '0',
        'pos_tabs' => 'meja,pesanan,member',
        'features_off' => 'pesanan,menu,tetangga,cek',
        'rules_off' => '',
        'rule_dealer' => '',
    ];

    /** Menu yang boleh ditaruh di tab bawah kasir (tampilan HP dan tablet). */
    public const POS_TABS = ['beranda', 'meja', 'pesanan', 'reservasi', 'game', 'member', 'acara', 'tutup', 'laporan', 'staf'];

    /** Tema papan TV. Kuncinya sama dengan THEMES di web/app/pages/pos/pengaturan.vue dan resources/js/tv.js. */
    public const TV_THEMES = ['klasik', 'panggung', 'neon'];

    /** Fitur yang bisa ditahan (disembunyikan) pemilik. Kuncinya sama dengan FEATURES di web/app/utils/nav.ts. */
    public const FEATURES = ['pesanan', 'menu', 'tetangga', 'cek'];

    /** Kunci yang bernilai angka. */
    public const NUMERIC = [
        'bill_block', 'min_rent_min', 'grace_min', 'alarm_min', 'tax_pct', 'max_discount_pct', 'kasir_discount_pct',
        'big_hand_faan', 'min_games_season', 'beginner_max', 'check_min_hands', 'check_win_pct',
        'day_cutoff', 'open_hours', 'receipt_width', 'print_kitchen', 'receipt_copies', 'qris_mdr_pct', 'qris_mdr_free_upto', 'edc_fee_pct',
        'deposit_max', 'deposit_min_topup', 'deposit_bonus_from', 'deposit_bonus_pct',
        'points_per_rp', 'points_on_partner', 'points_visit', 'points_per_hour', 'points_per_game',
        'tier_window_days', 'tier_silver_spend', 'tier_gold_spend', 'tier_silver_disc', 'tier_gold_disc',
        'guest_start', 'guest_order', 'kitchen_late_min', 'queue_public', 'reserve_dp', 'tv_seconds', 'tv_rotate',
    ];

    /** Kunci yang bernilai teks dan boleh diubah pemilik. */
    public const TEXT = [
        'venue_name', 'venue_tagline', 'venue_address', 'venue_logo', 'venue_whatsapp', 'receipt_footer',
        'prize_1', 'prize_2', 'prize_3', 'qris_image', 'game_ruleset', 'pos_tabs', 'features_off', 'rules_off', 'rule_dealer', 'tv_theme',
    ];

    /** Key layanan baca foto, disimpan terenkripsi. Tidak pernah ikut di all(), jadi tidak sampai ke layar mana pun. */
    private const VISION_KEY = 'vision_key';

    /** @var array<string, int|float|string>|null */
    private ?array $cache = null;

    /**
     * @return array<string, int|float|string>
     */
    public function all(): array
    {
        if ($this->cache === null) {
            $raw = self::DEFAULTS;
            foreach (DB::table('settings')->where('name', '!=', self::VISION_KEY)->get(['name', 'value']) as $row) {
                $raw[$row->name] = (string) $row->value;
            }
            $this->cache = [];
            foreach ($raw as $name => $value) {
                $this->cache[$name] = in_array($name, self::NUMERIC, true) && is_numeric($value) ? $value + 0 : $value;
            }
        }

        return $this->cache;
    }

    public function get(string $name, int|float|string|null $default = null): int|float|string|null
    {
        return $this->all()[$name] ?? $default;
    }

    /**
     * Aturan main yang dimatikan pemilik. Aturan utama tidak pernah ikut mati.
     * Aturan bawaan yang sudah dipensiunkan tidak ikut disebut (tidak bisa dipilih lagi).
     *
     * @return list<string>
     */
    public function rulesOff(): array
    {
        $main = (string) $this->get('game_ruleset', 'orama108');

        return array_values(array_filter(explode(',', (string) $this->get('rules_off', '')), fn (string $k): bool => $k !== '' && $k !== $main && ! in_array($k, RuleBook::RETIRED, true)));
    }

    public function ruleOn(string $key): bool
    {
        return ! in_array($key, $this->rulesOff(), true);
    }

    /**
     * Pilihan dealer yang diubah pemilik untuk aturan bawaan, misalnya "orama108:win,hk18:never".
     *
     * @return array<string, string>
     */
    public function ruleDealer(): array
    {
        $out = [];
        foreach (array_filter(explode(',', (string) $this->get('rule_dealer', ''))) as $pair) {
            [$key, $mode] = array_pad(explode(':', $pair, 2), 2, '');
            if (in_array($mode, ['never', 'win', 'win_or_draw'], true)) {
                $out[$key] = $mode;
            }
        }

        return $out;
    }

    public function visionKey(): ?string
    {
        $value = (string) DB::table('settings')->where('name', self::VISION_KEY)->value('value');
        if ($value === '') {
            return null;
        }
        try {
            return Crypt::decryptString($value);
        } catch (DecryptException) {
            return null;
        }
    }

    /** Teks kosong berarti baca foto dimatikan. */
    public function setVisionKey(string $key): void
    {
        $this->set(self::VISION_KEY, $key === '' ? '' : Crypt::encryptString($key));
    }

    public function set(string $name, int|float|string $value): void
    {
        DB::table('settings')->updateOrInsert(['name' => $name], ['value' => (string) $value]);
        $this->cache = null;
        Once::flush();
    }

    /**
     * Fitur sedang ditahan pemilik: menunya disembunyikan, datanya tetap ada.
     */
    public function held(string $feature): bool
    {
        return in_array($feature, explode(',', (string) $this->get('features_off', '')), true);
    }

    /**
     * Tamu boleh memesan dari HP: pengaturannya menyala dan layar pesanan tidak sedang ditahan,
     * karena pesanan tamu hanya bisa diterima dari layar itu.
     */
    public function guestCanOrder(): bool
    {
        return (bool) $this->get('guest_order', 0) && ! $this->held('pesanan');
    }

    /**
     * Tema papan TV yang dipakai sekarang. Bila ganti otomatis menyala, tema bergilir tiap hari usaha.
     */
    public function tvTheme(): string
    {
        if ((int) $this->get('tv_rotate', 0) === 1) {
            $day = (int) CarbonImmutable::parse($this->today(), 'UTC')->startOfDay()->timestamp / 86400;

            return self::TV_THEMES[(int) $day % count(self::TV_THEMES)];
        }
        $theme = (string) $this->get('tv_theme', 'klasik');

        return in_array($theme, self::TV_THEMES, true) ? $theme : 'klasik';
    }

    /**
     * Hari usaha saat ini menurut jam cutoff yang berlaku.
     */
    public function today(): string
    {
        return BusinessDay::of(now(), (int) $this->get('day_cutoff', 0));
    }
}
