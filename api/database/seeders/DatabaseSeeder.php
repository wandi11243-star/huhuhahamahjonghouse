<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Modules\Venue\Services\SettingsService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Data awal yang sama dengan skema lama. Aman dijalankan berulang (idempotent):
 * baris yang sudah ada tidak diganda, dan pengaturan yang sudah diubah pemilik tidak ditimpa.
 * Harga dan menu hanya contoh; pemilik menggantinya lewat /pos.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $this->settings();
            $this->accounts();
            $typeIds = $this->tableTypes();
            $this->venueTables($typeIds);
            $this->packages($typeIds);
            $this->happyHours($typeIds);
            $this->holidays();
            $this->discountPresets();
            $this->hourPacks();
            $this->menuCategories();
            $partnerIds = $this->partners();
            $productIds = $this->products($partnerIds);
            $this->rewards($productIds);
        });
    }

    private function settings(): void
    {
        foreach (SettingsService::DEFAULTS as $name => $value) {
            DB::table('settings')->insertOrIgnore(['name' => $name, 'value' => $value]);
        }
    }

    private function accounts(): void
    {
        // [kode, nama, tipe, akun sistem]
        $rows = [
            ['1-100', 'Kas tunai', 'aset', 1], ['1-110', 'Bank (QRIS dan transfer)', 'aset', 1], ['1-200', 'Persediaan minuman', 'aset', 1],
            ['2-100', 'Utang ke tetangga', 'kewajiban', 1], ['2-200', 'Deposit member', 'kewajiban', 1], ['2-300', 'Pajak daerah terutang', 'kewajiban', 1],
            ['2-400', 'DP reservasi', 'kewajiban', 1], ['2-500', 'Paket jam main prabayar', 'kewajiban', 1],
            ['3-100', 'Modal pemilik', 'modal', 1], ['3-200', 'Prive pemilik', 'modal', 1],
            ['4-100', 'Pendapatan sewa meja', 'pendapatan', 1], ['4-200', 'Penjualan minuman', 'pendapatan', 1],
            ['4-300', 'Komisi makanan tetangga', 'pendapatan', 1], ['4-400', 'Pendapatan lain-lain', 'pendapatan', 1],
            ['4-900', 'Diskon penjualan', 'pendapatan', 1],
            ['5-100', 'HPP minuman', 'beban', 1], ['5-200', 'Selisih dan buangan persediaan', 'beban', 1],
            ['6-100', 'Gaji dan upah', 'beban', 0], ['6-200', 'Sewa tempat', 'beban', 0], ['6-300', 'Listrik dan air', 'beban', 0],
            ['6-400', 'Internet dan langganan', 'beban', 0], ['6-500', 'Perlengkapan dan kebersihan', 'beban', 0],
            ['6-600', 'Perawatan meja dan AC', 'beban', 0], ['6-700', 'Promosi dan loyalty', 'beban', 1],
            ['6-800', 'Biaya QRIS dan bank', 'beban', 1], ['6-850', 'BPJS dan tunjangan', 'beban', 0],
            ['6-900', 'Beban lain-lain', 'beban', 0], ['6-950', 'Selisih kas', 'beban', 1],
        ];
        foreach ($rows as [$code, $name, $type, $system]) {
            DB::table('accounts')->insertOrIgnore([
                'code' => $code, 'name' => $name, 'type' => $type, 'is_system' => (bool) $system, 'active' => true,
            ]);
        }
    }

    /**
     * @return array<string, int> id jenis meja menurut nama
     */
    private function tableTypes(): array
    {
        $rows = [
            ['Regular', 'felt', 50000, 60000, 60000, 1],
            ['VIP', 'gold', 70000, 85000, 85000, 2],
        ];
        $ids = [];
        foreach ($rows as [$name, $color, $weekday, $weekend, $holiday, $sort]) {
            $ids[$name] = $this->firstOrInsert('table_types', ['name' => $name], [
                'color' => $color, 'rate_weekday' => $weekday, 'rate_weekend' => $weekend, 'rate_holiday' => $holiday, 'sort' => $sort,
            ]);
        }

        return $ids;
    }

    /**
     * @param  array<string, int>  $typeIds
     */
    private function venueTables(array $typeIds): void
    {
        $rows = [
            ['Meja 1', 'm1-k7q2', 'Regular', 1, 0, 0], ['Meja 2', 'm2-p4x9', 'Regular', 2, 1, 0], ['Meja 3', 'm3-t8d3', 'Regular', 3, 2, 0],
            ['Meja 4', 'm4-h2v6', 'Regular', 4, 0, 1], ['Meja 5', 'm5-w9c4', 'Regular', 5, 1, 1],
            ['Meja 6', 'm6-n3j8', 'VIP', 6, 0, 2], ['Meja 7', 'm7-r6f5', 'VIP', 7, 1, 2],
        ];
        foreach ($rows as [$name, $code, $type, $sort, $x, $y]) {
            DB::table('venue_tables')->insertOrIgnore([
                'name' => $name, 'code' => $code, 'type_id' => $typeIds[$type], 'sort' => $sort, 'pos_x' => $x, 'pos_y' => $y,
            ]);
        }
    }

    /**
     * @param  array<string, int>  $typeIds
     */
    private function packages(array $typeIds): void
    {
        $this->firstOrInsert('packages', ['name' => 'Paket 3 jam'], [
            'minutes' => 180, 'price_weekday' => 130000, 'price_weekend' => 160000, 'price_holiday' => 160000,
            'type_ids' => json_encode([$typeIds['Regular']]),
        ]);
        $this->firstOrInsert('packages', ['name' => 'Paket VIP 3 jam'], [
            'minutes' => 180, 'price_weekday' => 190000, 'price_weekend' => 230000, 'price_holiday' => 230000,
            'type_ids' => json_encode([$typeIds['VIP']]),
        ]);
    }

    /**
     * @param  array<string, int>  $typeIds
     */
    private function happyHours(array $typeIds): void
    {
        $this->firstOrInsert('happy_hours', ['name' => 'Happy hour siang'], [
            'days' => json_encode([1, 2, 3, 4, 5]), 'start_min' => 780, 'end_min' => 1020,
            'rates' => json_encode([(string) $typeIds['Regular'] => 40000, (string) $typeIds['VIP'] => 55000]),
        ]);
    }

    private function holidays(): void
    {
        foreach (['2026-12-25' => 'Natal', '2027-01-01' => 'Tahun Baru', '2027-02-06' => 'Imlek'] as $day => $name) {
            DB::table('holidays')->insertOrIgnore(['day' => $day, 'name' => $name]);
        }
    }

    private function discountPresets(): void
    {
        foreach ([['Ulang tahun member', 10], ['Pelajar', 10], ['Teman pemilik', 20]] as [$name, $pct]) {
            $this->firstOrInsert('discount_presets', ['name' => $name], ['pct' => $pct]);
        }
    }

    private function hourPacks(): void
    {
        $this->firstOrInsert('hour_packs', ['name' => '10 jam main'], ['minutes' => 600, 'price' => 450000, 'bonus_points' => 20]);
        $this->firstOrInsert('hour_packs', ['name' => '25 jam main'], ['minutes' => 1500, 'price' => 1050000, 'bonus_points' => 60]);
    }

    private function menuCategories(): void
    {
        foreach (['Hangat', 'Dingin', 'Camilan', 'Bakso', 'Nasi goreng', 'Kebab', 'Sate'] as $i => $name) {
            DB::table('menu_categories')->insertOrIgnore(['name' => $name, 'sort' => $i + 1]);
        }
    }

    /**
     * @return array<string, int>
     */
    private function partners(): array
    {
        $ids = [];
        foreach (['Bakso Mas Apit', 'Ajo Nasgor', 'Kebab', 'Sate Kacang'] as $name) {
            $ids[$name] = $this->firstOrInsert('partners', ['name' => $name], ['commission_pct' => 10]);
        }

        return $ids;
    }

    /**
     * Harga contoh. Stok awal 0: isi lewat Catat belanja supaya persediaan tercatat di pembukuan.
     *
     * @param  array<string, int>  $partnerIds
     * @return array<string, int>
     */
    private function products(array $partnerIds): array
    {
        $gula = ['name' => 'Gula', 'required' => 1, 'choices' => [['name' => 'Normal'], ['name' => 'Sedikit'], ['name' => 'Tanpa gula']]];
        $suhuEs = ['name' => 'Suhu', 'required' => 1, 'choices' => [['name' => 'Panas'], ['name' => 'Es', 'price' => 2000]]];
        $suhuJamu = ['name' => 'Suhu', 'required' => 1, 'choices' => [['name' => 'Hangat'], ['name' => 'Dingin']]];
        $manisTarik = ['name' => 'Manis', 'required' => 1, 'choices' => [['name' => 'Normal'], ['name' => 'Kurang manis']]];
        $manisEsTeh = ['name' => 'Manis', 'required' => 1, 'choices' => [['name' => 'Manis'], ['name' => 'Tawar']]];
        $gulaAren = ['name' => 'Gula aren', 'required' => 1, 'choices' => [['name' => 'Normal'], ['name' => 'Sedikit']]];
        $tambahan = ['name' => 'Tambahan', 'multi' => 1, 'choices' => [['name' => 'Shot espresso', 'price' => 5000]]];
        $pedas2 = ['name' => 'Pedas', 'required' => 1, 'choices' => [['name' => 'Tidak pedas'], ['name' => 'Pedas']]];
        $pedas3 = ['name' => 'Pedas', 'required' => 1, 'choices' => [['name' => 'Tidak pedas'], ['name' => 'Sedang'], ['name' => 'Pedas']]];

        // [nama, kategori, harga, HPP, stok minimum, stasiun, deskripsi, ikon, opsi, urutan]
        $own = [
            ['Wedang jahe', 'Hangat', 12000, 4000, 8, 'bar', 'Jahe merah bakar, gula aren, serai.', 'jahe', [$gula], 1],
            ['Jahe susu', 'Hangat', 15000, 5500, 8, 'bar', 'Jahe merah dan susu kental manis.', 'jahe', [$suhuEs], 2],
            ['Wedang uwuh', 'Hangat', 14000, 5000, 6, 'bar', 'Rempah kayu secang, cengkih, kayu manis.', 'rempah', [], 3],
            ['Jamu kunyit asam', 'Hangat', 13000, 4500, 6, 'bar', 'Kunyit, asam jawa, gula aren.', 'jamu', [$suhuJamu], 4],
            ['Teh tarik', 'Hangat', 12000, 4000, 8, 'bar', 'Teh hitam dan susu, ditarik.', 'teh', [$suhuEs, $manisTarik], 5],
            ['Es teh', 'Dingin', 8000, 2000, 15, 'bar', 'Teh melati.', 'teh', [$manisEsTeh], 1],
            ['Es kopi susu', 'Dingin', 16000, 6000, 8, 'bar', 'Espresso, susu segar, gula aren.', 'kopi', [$gulaAren, $tambahan], 2],
            ['Es jeruk', 'Dingin', 12000, 4500, 8, 'bar', 'Jeruk peras.', 'jeruk', [], 3],
            ['Air mineral', 'Dingin', 6000, 2500, 12, 'bar', 'Botol 600 ml.', 'air', [], 4],
            ['Kacang kulit', 'Camilan', 10000, 4000, 6, 'bar', 'Kacang rebus kulit, sepiring.', 'camilan', [], 1],
            ['Pisang goreng', 'Camilan', 15000, 5000, 6, 'dapur', 'Lima potong, taburan gula aren.', 'camilan', [], 2],
        ];
        $ids = [];
        foreach ($own as [$name, $category, $price, $cost, $low, $station, $description, $icon, $options, $sort]) {
            $ids[$name] = $this->firstOrInsert('products', ['name' => $name], [
                'category' => $category, 'price' => $price, 'cost' => $cost, 'stock' => 0, 'low_stock' => $low,
                'station' => $station, 'description' => $description, 'icon' => $icon, 'options' => json_encode($options), 'sort' => $sort,
            ]);
        }

        // [nama, kategori, harga, tetangga, ikon, urutan, opsi]
        $neighbour = [
            ['Bakso urat', 'Bakso', 20000, 'Bakso Mas Apit', 'bakso', 1, [$pedas2]],
            ['Mie ayam bakso', 'Bakso', 22000, 'Bakso Mas Apit', 'bakso', 2, []],
            ['Nasi goreng ayam', 'Nasi goreng', 20000, 'Ajo Nasgor', 'nasi', 1, [$pedas3]],
            ['Nasi goreng telur', 'Nasi goreng', 18000, 'Ajo Nasgor', 'nasi', 2, []],
            ['Kebab ayam', 'Kebab', 18000, 'Kebab', 'kebab', 1, []],
            ['Kebab daging', 'Kebab', 22000, 'Kebab', 'kebab', 2, []],
            ['Sate ayam 10 tusuk', 'Sate', 25000, 'Sate Kacang', 'sate', 1, []],
            ['Lontong sate', 'Sate', 28000, 'Sate Kacang', 'sate', 2, []],
        ];
        foreach ($neighbour as [$name, $category, $price, $partner, $icon, $sort, $options]) {
            $ids[$name] = $this->firstOrInsert('products', ['name' => $name], [
                'category' => $category, 'price' => $price, 'partner_id' => $partnerIds[$partner], 'station' => 'tetangga',
                'icon' => $icon, 'sort' => $sort, 'options' => json_encode($options),
            ]);
        }

        return $ids;
    }

    /**
     * @param  array<string, int>  $productIds
     */
    private function rewards(array $productIds): void
    {
        $this->firstOrInsert('rewards', ['name' => 'Gratis wedang jahe'], ['points' => 15, 'kind' => 'produk', 'product_id' => $productIds['Wedang jahe']]);
        $this->firstOrInsert('rewards', ['name' => 'Gratis es kopi susu'], ['points' => 20, 'kind' => 'produk', 'product_id' => $productIds['Es kopi susu']]);
        $this->firstOrInsert('rewards', ['name' => 'Gratis 1 jam main'], ['points' => 60, 'kind' => 'jam', 'minutes' => 60]);
        $this->firstOrInsert('rewards', ['name' => 'Potongan tagihan Rp40.000'], ['points' => 80, 'kind' => 'potongan', 'value' => 40000]);
    }

    /**
     * Mengembalikan id baris yang cocok dengan $keys, atau membuatnya dengan $values bila belum ada.
     *
     * @param  array<string, mixed>  $keys
     * @param  array<string, mixed>  $values
     */
    private function firstOrInsert(string $table, array $keys, array $values): int
    {
        $existing = DB::table($table)->where($keys)->value('id');

        return $existing !== null ? (int) $existing : (int) DB::table($table)->insertGetId($keys + $values);
    }
}
