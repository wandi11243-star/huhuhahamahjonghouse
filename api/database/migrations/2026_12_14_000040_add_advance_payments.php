<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Bayar duluan: satu orang membayar bagiannya sebelum tagihan meja lunas. `split` menyimpan siapa duduk
     * dari jam berapa sampai jam berapa, supaya pembagiannya sama di semua layar kasir.
     */
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table): void {
            $table->boolean('advance')->default(false)->after('voided');
        });
        Schema::table('bills', function (Blueprint $table): void {
            $table->json('split')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table): void {
            $table->dropColumn('advance');
        });
        Schema::table('bills', function (Blueprint $table): void {
            $table->dropColumn('split');
        });
    }
};
