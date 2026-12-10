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
        Schema::create('partners', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('phone', 32)->default('');
            $table->decimal('commission_pct', 5, 2)->default(0);
            $table->boolean('active')->default(true);
        });

        Schema::create('products', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('category');
            $table->bigInteger('price');
            $table->bigInteger('cost')->default(0);
            $table->foreignId('partner_id')->nullable()->constrained('partners');
            $table->integer('stock')->nullable(); // NULL = stok tidak dilacak
            $table->integer('low_stock')->default(0);
            $table->string('description', 500)->default('');
            $table->enum('station', ['bar', 'dapur', 'tetangga'])->default('bar');
            $table->json('options')->default(DB::raw('(JSON_ARRAY())'));
            $table->string('icon', 32)->default('');
            $table->mediumText('photo')->nullable();
            $table->boolean('sold_out')->default(false);
            $table->integer('sort')->default(0);
            $table->boolean('active')->default(true);
        });

        Schema::create('menu_categories', function (Blueprint $table): void {
            $table->string('name')->primary();
            $table->integer('sort')->default(0);
            $table->boolean('active')->default(true);
        });

        Schema::create('stock_moves', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained('products');
            $table->integer('qty');
            $table->string('reason');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });

        Schema::create('purchases', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained('products');
            $table->integer('qty');
            $table->bigInteger('unit_cost');
            $table->bigInteger('total');
            $table->enum('method', ['tunai', 'bank']);
            $table->string('supplier')->default('');
            $table->date('business_day');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });

        Schema::create('partner_settlements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('partner_id')->constrained('partners');
            $table->bigInteger('gross');
            $table->bigInteger('commission');
            $table->bigInteger('paid');
            $table->enum('method', ['tunai', 'bank'])->default('tunai');
            $table->date('business_day')->nullable();
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });
    }

    public function down(): void
    {
        foreach (['partner_settlements', 'purchases', 'stock_moves', 'menu_categories', 'products', 'partners'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
