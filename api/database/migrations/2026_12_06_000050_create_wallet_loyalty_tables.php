<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Tiga hal yang sengaja dipisah: skor permainan (hands), poin loyalty (loyalty_moves), saldo deposit (deposit_moves).
// Skor tidak pernah menghasilkan poin atau saldo.
return new class extends Migration
{
    public function up(): void
    {
        // Saldo deposit = SUM(amount). Hanya untuk membayar Huhu Haha.
        // Tidak ada jenis "transfer" antarmember, dan memang tidak boleh ada.
        Schema::create('deposit_moves', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('member_id')->constrained('members');
            $table->enum('kind', ['topup', 'bonus', 'bayar', 'refund', 'batal']);
            $table->bigInteger('amount');
            $table->enum('method', ['tunai', 'qris', 'bank', 'transfer', 'edc'])->nullable();
            $table->bigInteger('fee')->default(0);
            $table->foreignId('bill_id')->nullable()->constrained('bills');
            $table->string('note')->default('');
            $table->date('business_day');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });

        // Poin loyalty dari belanja. Tidak bisa ditukar uang atau saldo, tidak bisa dipindah.
        Schema::create('loyalty_moves', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('member_id')->constrained('members');
            $table->enum('kind', ['belanja', 'datang', 'jam', 'game', 'tukar', 'batal', 'koreksi']);
            $table->integer('points');
            $table->foreignId('bill_id')->nullable()->constrained('bills');
            $table->string('note')->default('');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });

        Schema::create('rewards', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->integer('points');
            $table->enum('kind', ['potongan', 'produk', 'jam']);
            $table->bigInteger('value')->default(0);
            $table->foreignId('product_id')->nullable()->constrained('products');
            $table->integer('minutes')->default(0);
            $table->boolean('active')->default(true);
        });

        // Voucher: hasil tukar poin atau pemberian staf. Dipakai sekali di kasir. Tidak bisa diuangkan.
        Schema::create('vouchers', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 32)->unique();
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->string('name');
            $table->enum('kind', ['potongan', 'produk', 'jam']);
            $table->bigInteger('value')->default(0);
            $table->foreignId('product_id')->nullable()->constrained('products');
            $table->integer('minutes')->default(0);
            $table->enum('source', ['tukar', 'staf'])->default('tukar');
            $table->integer('points')->default(0);
            $table->enum('status', ['aktif', 'dipakai', 'batal'])->default('aktif');
            $table->dateTime('expires_at', 3)->nullable();
            $table->foreignId('bill_id')->nullable()->constrained('bills');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('created_at', 3);
            $table->dateTime('used_at', 3)->nullable();
        });

        // Paket jam main prabayar. Saldo menit = SUM(minutes), nilai = SUM(value).
        Schema::create('hour_packs', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->integer('minutes');
            $table->bigInteger('price');
            $table->integer('bonus_points')->default(0);
            $table->boolean('active')->default(true);
        });

        Schema::create('hour_moves', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('member_id')->constrained('members');
            $table->enum('kind', ['beli', 'pakai', 'batal', 'koreksi', 'voucher']);
            $table->integer('minutes');
            $table->bigInteger('value')->default(0);
            $table->foreignId('pack_id')->nullable()->constrained('hour_packs');
            $table->foreignId('bill_id')->nullable()->constrained('bills');
            $table->string('note')->default('');
            $table->date('business_day');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });
    }

    public function down(): void
    {
        foreach (['hour_moves', 'hour_packs', 'vouchers', 'rewards', 'loyalty_moves', 'deposit_moves'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
