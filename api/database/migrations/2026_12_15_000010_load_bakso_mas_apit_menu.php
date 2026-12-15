<?php

declare(strict_types=1);

use Database\Seeders\BaksoMasApitSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Memasukkan menu makanan Bakso Mas Apit ke venue yang sudah berjalan.
     * Dilewati pada database baru (belum ada staf) dan bila menunya sudah pernah dimasukkan, supaya harga yang sudah diubah pemilik tidak tertimpa.
     */
    public function up(): void
    {
        if (! DB::table('staff')->exists()) {
            return;
        }
        $loaded = DB::table('products as p')->join('partners as pa', 'pa.id', '=', 'p.partner_id')
            ->where('pa.name', BaksoMasApitSeeder::PARTNER)->where('p.name', 'Bakso tok')->exists();
        if (! $loaded) {
            (new BaksoMasApitSeeder)->run();
        }
    }

    /**
     * Data menu tidak dihapus saat rollback: bisa sudah dipakai di tagihan.
     */
    public function down(): void {}
};
