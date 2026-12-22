<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Perubahan izin menu untuk peran bawaan kasir dan staf lantai. Hanya menu yang diubah pemilik yang disimpan;
     * menu lain tetap mengikuti batas bawaan.
     */
    public function up(): void
    {
        Schema::create('builtin_role_perms', function (Blueprint $table): void {
            $table->enum('role', ['kasir', 'floor'])->primary();
            $table->json('perms');
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('builtin_role_perms');
    }
};
