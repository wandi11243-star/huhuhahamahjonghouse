<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Tutup kasir: angka POS dan uang yang benar-benar ada (actual) per metode bayar.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('day_close_lines', function (Blueprint $table): void {
            $table->date('day');
            $table->enum('method', ['tunai', 'qris', 'transfer', 'edc']);
            $table->bigInteger('pos');
            $table->bigInteger('actual');
            $table->primary(['day', 'method']);
            $table->foreign('day')->references('day')->on('day_closes')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('day_close_lines');
    }
};
