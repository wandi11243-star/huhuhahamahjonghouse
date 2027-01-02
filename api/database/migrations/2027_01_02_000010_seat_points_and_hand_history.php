<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Poin ikut kursi: member_id = pemilik poin sekarang (kosong bila kursinya dilanjutkan tamu), played_by = yang benar-benar
     * memainkan hand itu. Dua kolom ini berbeda hanya bila pemainnya pergi lalu kursinya diisi orang lain.
     * Kolom baru di hands menyimpan siapa yang menghapus dan alasannya, untuk riwayat semua hand.
     */
    public function up(): void
    {
        Schema::table('hand_scores', function (Blueprint $t): void {
            $t->unsignedBigInteger('member_id')->nullable()->change();
            $t->foreignId('played_by')->nullable()->after('member_id')->constrained('members');
        });
        DB::table('hand_scores')->update(['played_by' => DB::raw('member_id')]);

        Schema::table('hands', function (Blueprint $t): void {
            $t->string('void_reason')->default('')->after('status');
            $t->foreignId('voided_by_staff')->nullable()->after('void_reason')->constrained('staff');
            $t->index(['occurred_at', 'id'], 'hands_time');
        });
    }

    public function down(): void
    {
        Schema::table('hands', function (Blueprint $t): void {
            $t->dropIndex('hands_time');
            $t->dropConstrainedForeignId('voided_by_staff');
            $t->dropColumn('void_reason');
        });
        DB::table('hand_scores')->whereNull('member_id')->delete();
        Schema::table('hand_scores', function (Blueprint $t): void {
            $t->dropConstrainedForeignId('played_by');
            $t->unsignedBigInteger('member_id')->nullable(false)->change();
        });
    }
};
