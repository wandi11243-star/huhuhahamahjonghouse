<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tagihan meja yang dibuka untuk sebuah reservasi, supaya DP-nya muncul saat bayar dan tidak tertukar dengan tamu lain.
     */
    public function up(): void
    {
        Schema::table('bills', function (Blueprint $table): void {
            $table->foreignId('reservation_id')->nullable()->constrained('reservations')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('bills', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('reservation_id');
        });
    }
};
