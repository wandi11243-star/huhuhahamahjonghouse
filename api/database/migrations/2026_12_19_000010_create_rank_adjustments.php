<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Perubahan peringkat oleh pemilik. Data hand tidak pernah dihapus: baris di sini hanya menyembunyikan skor dari peringkat.
     * kind reset: skor sebelum reset_at tidak dihitung (scope malam: hanya papan malam itu; semua: semua papan).
     * kind hide: skor satu member di satu game tidak dihitung. Dibatalkan dengan mengisi undone_at, jadi riwayatnya tetap ada.
     */
    public function up(): void
    {
        Schema::create('rank_adjustments', function (Blueprint $t): void {
            $t->id();
            $t->string('kind', 8);
            $t->string('scope', 8)->nullable();
            $t->foreignId('member_id')->nullable()->constrained('members');
            $t->foreignId('game_id')->nullable()->constrained('games');
            $t->dateTime('reset_at', 3)->nullable();
            $t->string('reason')->default('');
            $t->foreignId('staff_id')->nullable()->constrained('staff');
            $t->dateTime('created_at', 3);
            $t->dateTime('undone_at', 3)->nullable();
            $t->foreignId('undone_by')->nullable()->constrained('staff');
            $t->index(['kind', 'undone_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rank_adjustments');
    }
};
