<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

// Staf masuk dengan username dan password. PIN tetap dipakai untuk persetujuan supervisor.
// Selama password_hash kosong (akun lama), PIN lama berlaku sebagai password, jadi tidak ada akun yang terkunci.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('staff', function (Blueprint $table): void {
            $table->string('username', 30)->nullable()->unique()->after('name');
            $table->string('password_hash')->nullable()->after('pin_hash');
        });

        foreach (DB::table('staff')->orderBy('id')->get(['id', 'name']) as $staff) {
            $base = substr(Str::slug($staff->name, '.'), 0, 24);
            $base = strlen($base) >= 3 ? $base : "staf{$staff->id}";
            $taken = DB::table('staff')->where('username', $base)->exists();
            DB::table('staff')->where('id', $staff->id)->update(['username' => $taken ? "{$base}{$staff->id}" : $base]);
        }
    }

    public function down(): void
    {
        Schema::table('staff', function (Blueprint $table): void {
            $table->dropUnique(['username']);
            $table->dropColumn(['username', 'password_hash']);
        });
    }
};
