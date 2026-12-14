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
        // Kolom JSON dibuka dan tanda aktif dijadikan boolean, supaya formulir bisa mengirimnya kembali apa adanya.
        $rows = fn (string $t, string $order, array $json = []) => DB::table($t)->orderByRaw($order)->get()->map(function (object $r) use ($json): array {
            $row = ['active' => (bool) ($r->active ?? true)] + (array) $r;
            foreach ($json as $col) {
                $row[$col] = json_decode((string) $row[$col], true) ?: [];
            }

            return $row;
        })->all();

        return [
            'types' => $rows('table_types', 'sort, id'),
            'packages' => $rows('packages', 'id', ['type_ids']),
            'happy' => array_map(fn (array $h): array => ['rates' => (object) $h['rates']] + $h, $rows('happy_hours', 'id', ['days', 'rates'])),
            'holidays' => DB::table('holidays')->orderBy('day')->get()->all(), 'discounts' => $rows('discount_presets', 'id'), 'packs' => $rows('hour_packs', 'minutes'),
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
                    'rate_holiday' => (int) ($t['rate_holiday'] ?? 0) ?: $weekend, 'sort' => $i, 'active' => (bool) ($t['active'] ?? true)];
                $this->upsert('table_types', $t['id'] ?? null, $row);
            }
            foreach ((array) ($x['packages'] ?? []) as $p) {
                $weekday = (int) $p['price_weekday'];
                $weekend = (int) ($p['price_weekend'] ?? 0) ?: $weekday;
                $this->upsert('packages', $p['id'] ?? null, ['name' => trim($p['name']), 'minutes' => (int) $p['minutes'], 'price_weekday' => $weekday, 'price_weekend' => $weekend,
                    'price_holiday' => (int) ($p['price_holiday'] ?? 0) ?: $weekend, 'type_ids' => json_encode(array_map('intval', $p['type_ids'] ?? [])), 'active' => (bool) ($p['active'] ?? true)]);
            }
            foreach ((array) ($x['happy'] ?? []) as $h) {
                if ((int) $h['end_min'] <= (int) $h['start_min']) {
                    throw new DomainFail('Jam selesai happy hour harus setelah jam mulai.', 422, 'validasi');
                }
                $rates = array_filter(array_map('intval', (array) ($h['rates'] ?? [])), fn (int $v): bool => $v > 0);
                $this->upsert('happy_hours', $h['id'] ?? null, ['name' => trim($h['name']), 'days' => json_encode(array_map('intval', $h['days'] ?? [])),
                    'start_min' => (int) $h['start_min'], 'end_min' => (int) $h['end_min'], 'rates' => json_encode((object) $rates), 'active' => (bool) ($h['active'] ?? true)]);
            }
            if (array_key_exists('holidays', $x)) {
                DB::table('holidays')->delete();
                foreach ((array) $x['holidays'] as $h) {
                    DB::table('holidays')->updateOrInsert(['day' => $h['day']], ['name' => (string) ($h['name'] ?? '')]);
                }
            }
            foreach ((array) ($x['discounts'] ?? []) as $d) {
                $this->upsert('discount_presets', $d['id'] ?? null, ['name' => trim((string) ($d['name'] ?? 'Diskon')) ?: 'Diskon', 'pct' => max(0, min(100, (float) $d['pct'])),
                    'stackable' => (bool) ($d['stackable'] ?? false), 'active' => (bool) ($d['active'] ?? true)]);
            }
            foreach ((array) ($x['packs'] ?? []) as $p) {
                $this->upsert('hour_packs', $p['id'] ?? null, ['name' => trim($p['name']), 'minutes' => (int) $p['minutes'], 'price' => (int) $p['price'],
                    'bonus_points' => max(0, (int) ($p['bonus_points'] ?? 0)), 'active' => (bool) ($p['active'] ?? true)]);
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
