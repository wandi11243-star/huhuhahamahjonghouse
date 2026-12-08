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
        $emptyList = DB::raw('(JSON_ARRAY())');
        $emptyMap = DB::raw('(JSON_OBJECT())');

        // Jenis meja menentukan tarif per jam: hari kerja, akhir pekan, hari libur.
        Schema::create('table_types', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('color', 16)->default('felt');
            $table->bigInteger('rate_weekday');
            $table->bigInteger('rate_weekend');
            $table->bigInteger('rate_holiday');
            $table->integer('sort')->default(0);
            $table->boolean('active')->default(true);
        });

        // Dulu bernama tables_ (nama "tables" bentrok dengan kata kunci).
        Schema::create('venue_tables', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('code', 32)->unique();
            $table->foreignId('type_id')->constrained('table_types');
            $table->boolean('active')->default(true);
            $table->boolean('needs_clean')->default(false);
            $table->integer('pos_x')->default(0);
            $table->integer('pos_y')->default(0);
            $table->integer('sort')->default(0);
        });

        // Paket: durasi tetap dengan harga tetap per jenis hari.
        Schema::create('packages', function (Blueprint $table) use ($emptyList): void {
            $table->id();
            $table->string('name');
            $table->unsignedInteger('minutes');
            $table->bigInteger('price_weekday');
            $table->bigInteger('price_weekend');
            $table->bigInteger('price_holiday');
            $table->json('type_ids')->default($emptyList);
            $table->boolean('active')->default(true);
        });

        // Happy hour: tarif per jam khusus di jam tertentu, tidak berlaku di hari libur.
        Schema::create('happy_hours', function (Blueprint $table) use ($emptyMap): void {
            $table->id();
            $table->string('name');
            $table->json('days')->default(DB::raw('(JSON_ARRAY(1,2,3,4,5))'));
            $table->unsignedSmallInteger('start_min');
            $table->unsignedSmallInteger('end_min');
            $table->json('rates')->default($emptyMap);
            $table->boolean('active')->default(true);
        });

        Schema::create('holidays', function (Blueprint $table): void {
            $table->date('day')->primary();
            $table->string('name')->default('');
        });

        Schema::create('discount_presets', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->decimal('pct', 5, 2);
            $table->boolean('stackable')->default(false);
            $table->boolean('active')->default(true);
        });

        // mode: terbuka (dihitung saat selesai), jam (durasi dipesan di depan), paket.
        // pricing = salinan tarif saat meja dibuka, jadi perubahan harga tidak mengubah meja yang sedang jalan.
        Schema::create('table_sessions', function (Blueprint $table) use ($emptyMap): void {
            $table->id();
            $table->foreignId('table_id')->constrained('venue_tables');
            $table->string('label')->default('');
            $table->enum('mode', ['terbuka', 'jam', 'paket'])->default('terbuka');
            $table->unsignedInteger('planned_min')->default(0);
            $table->foreignId('package_id')->nullable()->constrained('packages');
            $table->json('pricing')->default($emptyMap);
            $table->dateTime('started_at', 3);
            $table->dateTime('ended_at', 3)->nullable();
            $table->foreignId('started_by')->nullable()->constrained('staff');
            // MySQL tidak punya indeks parsial: kolom turunan bernilai NULL (bebas duplikat) saat sesi selesai.
            $table->unsignedBigInteger('running_table_id')->nullable()
                ->storedAs('CASE WHEN ended_at IS NULL THEN table_id END')->unique('one_running_session');
        });
    }

    public function down(): void
    {
        foreach (['table_sessions', 'discount_presets', 'holidays', 'happy_hours', 'packages', 'venue_tables', 'table_types'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
