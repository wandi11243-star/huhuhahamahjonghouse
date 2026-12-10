<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Pembukuan double-entry.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('accounts', function (Blueprint $table): void {
            $table->string('code', 8)->primary();
            $table->string('name');
            $table->enum('type', ['aset', 'kewajiban', 'modal', 'pendapatan', 'beban']);
            $table->boolean('is_system')->default(false);
            $table->boolean('active')->default(true);
        });

        Schema::create('journals', function (Blueprint $table): void {
            $table->id();
            $table->date('business_day')->index('journals_day');
            $table->string('ref_type', 32);
            $table->unsignedBigInteger('ref_id')->nullable();
            $table->string('memo')->default('');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });

        Schema::create('journal_lines', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('journal_id')->constrained('journals');
            $table->string('account', 8)->index('journal_lines_acc');
            $table->bigInteger('debit')->default(0);
            $table->bigInteger('credit')->default(0);
            $table->foreign('account')->references('code')->on('accounts');
        });

        Schema::create('day_closes', function (Blueprint $table): void {
            $table->date('day')->primary();
            $table->bigInteger('cash_system');
            $table->bigInteger('cash_counted');
            $table->bigInteger('qris_system');
            $table->bigInteger('qris_counted');
            $table->string('note')->default('');
            $table->boolean('closed')->default(true);
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });
    }

    public function down(): void
    {
        foreach (['day_closes', 'journal_lines', 'journals', 'accounts'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
