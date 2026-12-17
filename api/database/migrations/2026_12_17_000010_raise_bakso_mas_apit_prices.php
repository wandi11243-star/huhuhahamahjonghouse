<?php

declare(strict_types=1);

use Database\Seeders\BaksoMasApitSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Permintaan pemilik (17 Desember 2026): harga dasar semua menu Bakso Mas Apit naik Rp1.000, termasuk yang nonaktif.
     * Harga tambahan pilihan (bakso urat, pakai mie, dan lain-lain) tidak berubah. Tagihan lama tetap memakai harga saat dipesan.
     * Dilewati pada database baru: seeder sudah memakai harga baru.
     */
    public function up(): void
    {
        if (! DB::table('staff')->exists()) {
            return;
        }
        $partner = DB::table('partners')->where('name', BaksoMasApitSeeder::PARTNER)->value('id');
        if ($partner !== null) {
            DB::table('products')->where('partner_id', $partner)->increment('price', 1000);
        }
    }

    public function down(): void
    {
        if (! DB::table('staff')->exists()) {
            return;
        }
        $partner = DB::table('partners')->where('name', BaksoMasApitSeeder::PARTNER)->value('id');
        if ($partner !== null) {
            DB::table('products')->where('partner_id', $partner)->where('price', '>=', 1000)->decrement('price', 1000);
        }
    }
};
