<?php

declare(strict_types=1);

namespace App\Modules\Admin\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Harga: jenis meja, paket, happy hour, hari libur, preset diskon, paket jam member, dan aturan tagihan.
 */
class PricingAdmin
{
    private const BILLING = ['bill_block', 'min_rent_min', 'grace_min', 'alarm_min', 'max_discount_pct', 'kasir_discount_pct'];

    public function __construct(private readonly SettingsService $settings, private readonly AuditLogger $audit) {}

    /**
     * @return array<string, mixed>
     */
    public function get(): array
    {
        $s = $this->settings->all();
        $rows = fn (string $t, string $order) => DB::table($t)->orderByRaw($order)->get();

        return [
            'types' => $rows('table_types', 'sort, id')->all(),
            'packages' => $rows('packages', 'id')->map(fn (object $p): array => (array) $p + ['type_ids' => json_decode((string) $p->type_ids, true) ?: []])->all(),
            'happy' => $rows('happy_hours', 'id')->map(fn (object $h): array => (array) $h + ['days' => json_decode((string) $h->days, true) ?: [], 'rates' => json_decode((string) $h->rates, true) ?: (object) []])->all(),
            'holidays' => $rows('holidays', 'day')->all(), 'discounts' => $rows('discount_presets', 'id')->all(), 'packs' => $rows('hour_packs', 'minutes')->all(),
            'billing' => array_intersect_key($s, array_flip(self::BILLING)),
        ];
    }

    /**
     * @param  array<string, mixed>  $x
     */
    public function save(array $x, int $staffId): void
    {
        DB::transaction(function () use ($x, $staffId): void {
            foreach ((array) ($x['types'] ?? []) as $i => $t) {
                $weekday = (int) $t['rate_weekday'];
                $weekend = (int) ($t['rate_weekend'] ?? 0) ?: $weekday;
                $row = ['name' => trim($t['name']), 'color' => $t['color'] ?? 'felt', 'rate_weekday' => $weekday, 'rate_weekend' => $weekend,
                    'rate_holiday' => (int) ($t['rate_holiday'] ?? 0) ?: $weekend, 'sort' => $i, 'active' => ($t['active'] ?? true) !== false];
                $this->upsert('table_types', $t['id'] ?? null, $row);
            }
            foreach ((array) ($x['packages'] ?? []) as $p) {
                $weekday = (int) $p['price_weekday'];
                $weekend = (int) ($p['price_weekend'] ?? 0) ?: $weekday;
                $this->upsert('packages', $p['id'] ?? null, ['name' => trim($p['name']), 'minutes' => (int) $p['minutes'], 'price_weekday' => $weekday, 'price_weekend' => $weekend,
                    'price_holiday' => (int) ($p['price_holiday'] ?? 0) ?: $weekend, 'type_ids' => json_encode(array_map('intval', $p['type_ids'] ?? [])), 'active' => ($p['active'] ?? true) !== false]);
            }
            foreach ((array) ($x['happy'] ?? []) as $h) {
                if ((int) $h['end_min'] <= (int) $h['start_min']) {
                    throw new DomainFail('Jam selesai happy hour harus setelah jam mulai.', 422, 'validasi');
                }
                $rates = array_filter(array_map('intval', (array) ($h['rates'] ?? [])), fn (int $v): bool => $v > 0);
                $this->upsert('happy_hours', $h['id'] ?? null, ['name' => trim($h['name']), 'days' => json_encode(array_map('intval', $h['days'] ?? [])),
                    'start_min' => (int) $h['start_min'], 'end_min' => (int) $h['end_min'], 'rates' => json_encode((object) $rates), 'active' => ($h['active'] ?? true) !== false]);
            }
            if (array_key_exists('holidays', $x)) {
                DB::table('holidays')->delete();
                foreach ((array) $x['holidays'] as $h) {
                    DB::table('holidays')->updateOrInsert(['day' => $h['day']], ['name' => (string) ($h['name'] ?? '')]);
                }
            }
            foreach ((array) ($x['discounts'] ?? []) as $d) {
                $this->upsert('discount_presets', $d['id'] ?? null, ['name' => trim((string) ($d['name'] ?? 'Diskon')) ?: 'Diskon', 'pct' => max(0, min(100, (float) $d['pct'])),
                    'stackable' => (bool) ($d['stackable'] ?? false), 'active' => ($d['active'] ?? true) !== false]);
            }
            foreach ((array) ($x['packs'] ?? []) as $p) {
                $this->upsert('hour_packs', $p['id'] ?? null, ['name' => trim($p['name']), 'minutes' => (int) $p['minutes'], 'price' => (int) $p['price'],
                    'bonus_points' => max(0, (int) ($p['bonus_points'] ?? 0)), 'active' => ($p['active'] ?? true) !== false]);
            }
            foreach (self::BILLING as $k) {
                if (isset($x['billing'][$k])) {
                    $this->settings->set($k, (int) $x['billing'][$k]);
                }
            }
            $this->audit->record('ubah_harga', implode(',', array_keys($x)), $staffId);
        });
    }

    /**
     * @param  array<string, mixed>  $row
     */
    private function upsert(string $table, mixed $id, array $row): void
    {
        if (! empty($id)) {
            if (DB::table($table)->where('id', $id)->update($row) === 0 && ! DB::table($table)->where('id', $id)->exists()) {
                throw DomainFail::notFound('Data harga tidak ditemukan.');
            }

            return;
        }
        DB::table($table)->insert($row);
    }
}
