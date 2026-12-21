<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Peran buatan pemilik: nama, dasar (kasir boleh pegang uang, lantai tidak), dan izin per menu
     * (0 tidak bisa, 1 lihat saja, 2 kelola). Staf tanpa peran buatan memakai peran bawaan seperti sebelumnya.
     */
    public function up(): void
    {
        Schema::create('staff_roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 40)->unique();
            $table->enum('base', ['kasir', 'floor']);
            $table->json('perms');
            $table->timestamps();
        });
        Schema::table('staff', function (Blueprint $table): void {
            $table->foreignId('role_id')->nullable()->after('role')->constrained('staff_roles')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('staff', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('role_id');
        });
        Schema::dropIfExists('staff_roles');
    }
};
