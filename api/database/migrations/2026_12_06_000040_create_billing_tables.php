<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bills', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('session_id')->nullable()->unique()->constrained('table_sessions');
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->string('label')->default('');
            $table->enum('status', ['open', 'paid', 'void'])->default('open');
            $table->bigInteger('table_amount')->default(0);
            $table->integer('table_minutes')->default(0);
            $table->string('table_mode', 16)->nullable();
            $table->string('table_type')->nullable();
            $table->boolean('table_hh')->default(false);
            $table->json('table_lines')->default(DB::raw('(JSON_ARRAY())'));
            $table->string('guest_name', 64)->default('');
            $table->bigInteger('self_amount')->default(0);
            $table->bigInteger('other_amount')->default(0);
            $table->bigInteger('partner_amount')->default(0);
            $table->bigInteger('discount')->default(0);
            $table->bigInteger('tax')->default(0);
            $table->bigInteger('total')->default(0);
            $table->string('method', 16)->nullable();
            $table->bigInteger('cash_received')->nullable();
            $table->dateTime('opened_at', 3);
            $table->dateTime('paid_at', 3)->nullable();
            $table->date('business_day')->nullable();
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->string('void_reason')->nullable();
            $table->index(['status', 'business_day'], 'bills_day');
        });

        Schema::create('bill_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('bill_id')->constrained('bills');
            $table->foreignId('product_id')->nullable()->constrained('products');
            $table->string('name');
            $table->string('category')->default('');
            $table->bigInteger('price');
            $table->bigInteger('cost')->default(0);
            $table->integer('qty');
            $table->foreignId('partner_id')->nullable()->constrained('partners');
            $table->decimal('commission_pct', 5, 2)->default(0);
            $table->string('note')->default('');
            $table->string('options', 500)->default('');
            $table->string('station', 16)->default('bar');
            $table->enum('source', ['staf', 'tamu'])->default('staf');
            // menunggu = pesanan tamu dari HP yang belum dikonfirmasi staf; sisanya alur dapur dan bar.
            $table->enum('status', ['menunggu', 'baru', 'proses', 'siap', 'diantar', 'ditolak'])->default('baru');
            $table->boolean('voided')->default(false);
            $table->foreignId('settlement_id')->nullable()->constrained('partner_settlements');
            $table->dateTime('added_at', 3);
            $table->dateTime('ready_at', 3)->nullable();
            $table->dateTime('served_at', 3)->nullable();
        });

        // Potongan pada tagihan: diskon manual pemilik, diskon tier member, atau hadiah loyalty.
        // reward_id dan voucher_id mendapat kunci asing di migration terakhir (tabelnya dibuat sesudah ini).
        Schema::create('bill_adjustments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('bill_id')->constrained('bills');
            $table->enum('kind', ['diskon', 'tier', 'reward', 'voucher']);
            $table->string('label');
            $table->bigInteger('amount');
            $table->unsignedBigInteger('reward_id')->nullable();
            $table->unsignedBigInteger('voucher_id')->nullable();
            $table->integer('points')->default(0);
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->foreignId('approved_by')->nullable()->constrained('staff');
        });

        Schema::create('payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('bill_id')->constrained('bills');
            $table->enum('method', ['tunai', 'qris', 'transfer', 'edc', 'deposit', 'dp', 'jam']);
            $table->bigInteger('amount');
            $table->bigInteger('fee')->default(0);
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->bigInteger('cash_received')->nullable();
            $table->integer('minutes')->default(0);
            $table->unsignedBigInteger('reservation_id')->nullable();
            $table->unsignedBigInteger('shift_id')->nullable();
            $table->date('business_day')->index('payments_day');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->boolean('voided')->default(false);
            $table->dateTime('occurred_at', 3);
        });
    }

    public function down(): void
    {
        foreach (['payments', 'bill_adjustments', 'bill_items', 'bills'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
