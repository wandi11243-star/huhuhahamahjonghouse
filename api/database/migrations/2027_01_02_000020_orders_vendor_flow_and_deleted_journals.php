<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Pesanan tanpa meja: nomor urut per hari usaha, dan makan di sini (sini) atau dibawa pulang (bawa).
        Schema::table('bills', function (Blueprint $t): void {
            $t->date('order_day')->nullable();
            $t->unsignedSmallInteger('order_no')->nullable();
            $t->string('order_type', 8)->nullable();
            $t->unique(['order_day', 'order_no'], 'bills_order_no');
        });

        // Titipan tetangga: kapan WA-nya dikirim. Pesanan yang dihapus tetap tersimpan dengan alasan dan nama stafnya.
        Schema::table('bill_items', function (Blueprint $t): void {
            $t->dateTime('sent_at', 3)->nullable();
            $t->foreignId('sent_by')->nullable()->constrained('staff');
            $t->string('void_reason')->default('');
            $t->foreignId('voided_by')->nullable()->constrained('staff');
            $t->dateTime('voided_at', 3)->nullable();
            $t->index(['added_at', 'partner_id'], 'bill_items_time');
        });

        Schema::table('purchases', function (Blueprint $t): void {
            $t->dateTime('voided_at', 3)->nullable();
            $t->foreignId('voided_by')->nullable()->constrained('staff');
            $t->string('void_reason')->default('');
        });

        // Catatan keuangan yang dihapus pemilik. Isinya dipindah ke sini supaya semua laporan langsung menyesuaikan
        // dan catatannya masih bisa dipulihkan dengan nomor yang sama.
        Schema::create('deleted_journals', function (Blueprint $t): void {
            $t->id();
            $t->unsignedBigInteger('journal_id');
            $t->date('business_day');
            $t->string('ref_type', 32);
            $t->string('memo')->default('');
            $t->json('lines');
            $t->foreignId('staff_id')->nullable()->constrained('staff');
            $t->dateTime('occurred_at', 3);
            $t->string('reason');
            $t->foreignId('deleted_by')->constrained('staff');
            $t->dateTime('deleted_at', 3);
            $t->foreignId('restored_by')->nullable()->constrained('staff');
            $t->dateTime('restored_at', 3)->nullable();
            $t->index(['restored_at', 'business_day']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('deleted_journals');
        Schema::table('purchases', function (Blueprint $t): void {
            $t->dropConstrainedForeignId('voided_by');
            $t->dropColumn(['voided_at', 'void_reason']);
        });
        Schema::table('bill_items', function (Blueprint $t): void {
            $t->dropIndex('bill_items_time');
            $t->dropConstrainedForeignId('sent_by');
            $t->dropConstrainedForeignId('voided_by');
            $t->dropColumn(['sent_at', 'void_reason', 'voided_at']);
        });
        Schema::table('bills', function (Blueprint $t): void {
            $t->dropUnique('bills_order_no');
            $t->dropColumn(['order_day', 'order_no', 'order_type']);
        });
    }
};
