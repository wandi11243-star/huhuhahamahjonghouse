<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Permintaan pemilik (21 Desember 2026): sewa meja minimal 1 jam, sesudahnya dihitung per menit tanpa toleransi.
     * Main 40 menit ditagih 1 jam, main 1 jam 29 menit ditagih 1 jam 29 menit.
     * Meja yang sedang jalan tetap memakai tarif saat dibuka.
     */
    public function up(): void
    {
        foreach (['bill_block' => '1', 'grace_min' => '0', 'min_rent_min' => '60'] as $name => $value) {
            DB::table('settings')->updateOrInsert(['name' => $name], ['value' => $value]);
        }
    }

    public function down(): void
    {
        foreach (['bill_block' => '15', 'grace_min' => '5'] as $name => $value) {
            DB::table('settings')->updateOrInsert(['name' => $name], ['value' => $value]);
        }
    }
};
