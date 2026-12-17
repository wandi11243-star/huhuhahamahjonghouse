<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Menu makanan Bakso Mas Apit (tetangga), dari daftar menu cetak mereka. Minuman tidak dimasukkan.
 * Varian bakso dibuat sebagai pilihan supaya daftar menu di HP tamu tetap pendek.
 * Aman dijalankan berulang: produk dicocokkan per nama, menu lama milik tetangga ini yang tidak ada di daftar disembunyikan.
 *
 * php artisan db:seed --class=BaksoMasApitSeeder
 */
class BaksoMasApitSeeder extends Seeder
{
    public const PARTNER = 'Bakso Mas Apit';

    public function run(): void
    {
        $isi = ['name' => 'Pilihan', 'required' => 1, 'multi' => 0, 'choices' => [
            ['name' => 'Bakso kecil'], ['name' => 'Bakso urat', 'price' => 3000], ['name' => 'Bakso telur', 'price' => 3000], ['name' => 'Bakso keju', 'price' => 3000],
        ]];
        $mieAyam = ['name' => 'Pilihan', 'required' => 1, 'multi' => 0, 'choices' => [
            ['name' => 'Polos'], ['name' => 'Bakso kecil', 'price' => 3000], ['name' => 'Bakso urat', 'price' => 6000],
            ['name' => 'Bakso telur', 'price' => 6000], ['name' => 'Bakso keju', 'price' => 6000], ['name' => 'Bakso komplit', 'price' => 8000],
        ]];
        $jumbo = ['name' => 'Mie', 'required' => 1, 'multi' => 0, 'choices' => [['name' => 'Tanpa mie'], ['name' => 'Pakai mie', 'price' => 5000]]];
        $tahu = ['name' => 'Isi', 'required' => 1, 'multi' => 0, 'choices' => [['name' => 'Original'], ['name' => 'Ayam', 'price' => 2000], ['name' => 'Bakso', 'price' => 2000]]];

        // Harga naik Rp1.000 per 17 Desember 2026.
        // [nama, kategori, harga dasar, deskripsi, ikon, urutan, opsi]
        $menu = [
            ['Bakso tok', 'Bakso', 14000, 'Kuah bakso tanpa mie.', 'bakso', 1, [$isi]],
            ['Mie bakso', 'Bakso', 14000, 'Bakso dengan mie.', 'bakso', 2, [$isi]],
            ['Bakso jumbo', 'Bakso', 31000, 'Satu bakso besar.', 'bakso', 3, [$jumbo]],
            ['Mie ayam', 'Mie ayam', 16000, 'Bisa ditambah bakso.', 'bakso', 1, [$mieAyam]],
            ['Pangsit bakso', 'Pangsit', 15000, '', 'bakso', 1, [$isi]],
            ['Pangsit ayam', 'Pangsit', 15000, '', 'bakso', 2, []],
            ['Tahu isi', 'Tahu isi', 4000, 'Harga per buah.', 'camilan', 1, [$tahu]],
            ['Miso', 'Miso & soto', 14000, '', 'bakso', 1, []],
            ['Soto', 'Miso & soto', 14000, '', 'bakso', 2, []],
            ['Tetelan daging', 'Miso & soto', 8000, 'Tambahan tetelan.', 'bakso', 3, []],
        ];

        DB::transaction(function () use ($menu): void {
            $partnerId = DB::table('partners')->where('name', self::PARTNER)->value('id')
                ?? DB::table('partners')->insertGetId(['name' => self::PARTNER, 'phone' => '', 'commission_pct' => 0]);

            foreach (array_unique(array_column($menu, 1)) as $category) {
                DB::table('menu_categories')->insertOrIgnore(['name' => $category, 'sort' => 99, 'active' => true]);
            }

            foreach ($menu as [$name, $category, $price, $description, $icon, $sort, $options]) {
                DB::table('products')->updateOrInsert(['partner_id' => $partnerId, 'name' => $name], [
                    'category' => $category, 'price' => $price, 'cost' => 0, 'stock' => null, 'station' => 'tetangga',
                    'description' => $description, 'icon' => $icon, 'sort' => $sort, 'active' => true,
                    'options' => json_encode($options, JSON_UNESCAPED_UNICODE),
                ]);
            }

            DB::table('products')->where('partner_id', $partnerId)->whereNotIn('name', array_column($menu, 0))->update(['active' => false]);
        });
    }
}
