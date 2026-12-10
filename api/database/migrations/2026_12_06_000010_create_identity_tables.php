<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Waktu: DATETIME(3) UTC. Uang: BIGINT rupiah bulat. Hari usaha: DATE (WIB, dipotong jam day_cutoff).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('settings', function (Blueprint $table): void {
            $table->string('name', 64)->primary();
            $table->mediumText('value'); // bisa berisi gambar (logo, QRIS) sebagai data URL
        });

        Schema::create('staff', function (Blueprint $table): void {
            $table->id();
            $table->string('name')->unique();
            $table->enum('role', ['owner', 'kasir', 'floor']);
            $table->string('phone', 32)->default('');
            $table->boolean('supervisor')->default(false);
            $table->string('pin_hash');
            $table->boolean('active')->default(true);
            $table->unsignedInteger('failed')->default(0);
            $table->dateTime('locked_until', 3)->nullable();
            $table->dateTime('created_at', 3);
        });

        Schema::create('members', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('nickname')->unique(); // collation *_ci: unik tanpa peduli huruf besar/kecil
            $table->string('phone', 32)->unique();
            $table->string('avatar', 16)->default('chun');
            $table->string('member_code', 16)->unique();
            $table->string('pin_hash');
            $table->dateTime('agreed_at', 3);
            $table->boolean('blocked')->default(false);
            $table->unsignedInteger('failed')->default(0);
            $table->dateTime('locked_until', 3)->nullable();
            $table->dateTime('created_at', 3);
        });

        // Gantungan NFC berisi alamat /k/<code>. Kode ini bukan kunci masuk: PIN tetap diminta.
        Schema::create('nfc_tags', function (Blueprint $table): void {
            $table->string('code', 32)->primary();
            $table->foreignId('member_id')->unique()->constrained('members');
            $table->dateTime('created_at', 3);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nfc_tags');
        Schema::dropIfExists('members');
        Schema::dropIfExists('staff');
        Schema::dropIfExists('settings');
    }
};
