<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Shift kasir: modal laci di awal, hitung uang di akhir.
        Schema::create('shifts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('staff_id')->constrained('staff');
            $table->dateTime('opened_at', 3);
            $table->bigInteger('opening_cash');
            $table->dateTime('closed_at', 3)->nullable();
            $table->bigInteger('expected_cash')->nullable();
            $table->bigInteger('counted_cash')->nullable();
            $table->foreignId('closed_by')->nullable()->constrained('staff');
            $table->string('note')->default('');
            // Satu shift terbuka per staf (pengganti indeks parsial).
            $table->unsignedBigInteger('open_staff_id')->nullable()
                ->storedAs('CASE WHEN closed_at IS NULL THEN staff_id END')->unique('one_open_shift');
        });

        Schema::create('attendance', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('staff_id')->constrained('staff');
            $table->date('business_day');
            $table->dateTime('clock_in', 3);
            $table->dateTime('clock_out', 3)->nullable();
        });

        // Panggilan dari HP tamu: panggil staf atau minta tagihan.
        Schema::create('table_calls', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('table_id')->constrained('venue_tables');
            $table->enum('kind', ['staf', 'tagihan']);
            $table->string('note')->default('');
            $table->dateTime('occurred_at', 3);
            $table->dateTime('done_at', 3)->nullable();
            $table->foreignId('done_by')->nullable()->constrained('staff');
        });

        Schema::create('queue_entries', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('phone', 32)->default('');
            $table->unsignedSmallInteger('pax')->default(4);
            $table->foreignId('type_id')->nullable()->constrained('table_types');
            $table->string('note')->default('');
            $table->enum('status', ['menunggu', 'dipanggil', 'duduk', 'batal'])->default('menunggu');
            $table->foreignId('table_id')->nullable()->constrained('venue_tables');
            $table->date('business_day');
            $table->dateTime('created_at', 3);
            $table->dateTime('called_at', 3)->nullable();
            $table->dateTime('done_at', 3)->nullable();
        });

        Schema::create('reservations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('table_id')->nullable()->constrained('venue_tables');
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->string('name');
            $table->string('phone', 32)->default('');
            $table->dateTime('start_at', 3)->index('reservations_start');
            $table->unsignedSmallInteger('duration_min')->default(120);
            $table->unsignedSmallInteger('pax')->default(4);
            $table->string('note')->default('');
            $table->enum('status', ['aktif', 'datang', 'batal', 'tidak_datang'])->default('aktif');
            $table->bigInteger('dp_amount')->default(0);
            $table->string('dp_method', 16)->nullable();
            $table->date('dp_day')->nullable();
            $table->enum('dp_status', ['tidak', 'dibayar', 'dipakai', 'hangus', 'dikembalikan'])->default('tidak');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('created_at', 3);
        });
    }

    public function down(): void
    {
        foreach (['reservations', 'queue_entries', 'table_calls', 'attendance', 'shifts'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
