<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Kunci asing ke tabel yang dibuat belakangan (urutan pembuatan tabel saling menunjuk).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table): void {
            $table->foreign('reservation_id')->references('id')->on('reservations');
            $table->foreign('shift_id')->references('id')->on('shifts');
        });
        Schema::table('bill_adjustments', function (Blueprint $table): void {
            $table->foreign('reward_id')->references('id')->on('rewards');
            $table->foreign('voucher_id')->references('id')->on('vouchers');
        });
        Schema::table('games', function (Blueprint $table): void {
            $table->foreign('event_id')->references('id')->on('events');
        });
    }

    public function down(): void
    {
        Schema::table('games', fn (Blueprint $t) => $t->dropForeign(['event_id']));
        Schema::table('bill_adjustments', function (Blueprint $t): void {
            $t->dropForeign(['reward_id']);
            $t->dropForeign(['voucher_id']);
        });
        Schema::table('payments', function (Blueprint $t): void {
            $t->dropForeign(['reservation_id']);
            $t->dropForeign(['shift_id']);
        });
    }
};
