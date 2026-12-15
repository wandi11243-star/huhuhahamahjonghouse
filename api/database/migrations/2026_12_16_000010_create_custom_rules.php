<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Aturan main buatan pemilik: disusun dari template yang ada (daftar kombinasi, cara bayar, angka dasar).
     * Kuncinya "c{id}" dan dipakai di games.ruleset seperti aturan bawaan. Yang dihapus hanya diarsipkan
     * supaya game lama tetap bisa ditampilkan.
     */
    public function up(): void
    {
        Schema::create('custom_rules', function (Blueprint $t): void {
            $t->id();
            $t->string('name', 40);
            $t->json('def');
            $t->boolean('archived')->default(false);
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('custom_rules');
    }
};
