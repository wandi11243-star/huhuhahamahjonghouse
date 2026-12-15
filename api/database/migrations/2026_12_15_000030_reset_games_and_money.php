<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Sekali jalan, atas permintaan pemilik (15 Des 2026): data percobaan dibersihkan sebelum buka sungguhan.
 * - Peringkat: semua game, hand, skor, juara musim, dan daftar "perlu dicek" dihapus.
 * - Uang: semua tagihan, pembayaran, kas, jurnal, tutup kasir, shift, setoran tetangga, dan belanja stok dihapus.
 *   Deposit, poin, dan jam main member dihitung dari riwayatnya, jadi ikut kembali ke nol; voucher juga dihapus.
 * Yang tetap: member, staf, meja, menu, harga, pengaturan, acara (tanpa ronde), reservasi, dan log aktivitas.
 * Database dicadangkan oleh workflow deploy sebelum migration ini jalan.
 */
return new class extends Migration
{
    /** Urutan aman untuk foreign key: anak dulu, lalu induknya. */
    private const TABLES = [
        // peringkat
        'hand_scores', 'hands', 'game_log', 'game_seats', 'games', 'season_awards', 'checks', 'event_rounds',
        // uang
        'vouchers', 'deposit_moves', 'loyalty_moves', 'hour_moves', 'payments', 'bill_adjustments', 'bill_items', 'bills',
        'partner_settlements', 'journal_lines', 'journals', 'day_close_lines', 'day_closes', 'shifts', 'purchases', 'stock_moves',
        // meja yang sedang jalan ikut ditutup karena tagihannya sudah tidak ada
        'table_calls', 'table_sessions',
    ];

    public function up(): void
    {
        DB::transaction(function (): void {
            foreach (self::TABLES as $table) {
                DB::table($table)->delete();
            }
            DB::table('events')->where('status', 'main')->update(['status' => 'daftar']);
            DB::table('venue_tables')->update(['needs_clean' => false]);
            if (DB::table('staff')->exists()) {
                DB::table('audit_log')->insert([
                    'action' => 'ubah_pengaturan', 'detail' => 'Data percobaan dihapus: peringkat dan semua transaksi uang.', 'occurred_at' => now(),
                ]);
            }
        });
    }

    public function down(): void
    {
        // Data yang dihapus hanya bisa kembali dari cadangan database.
    }
};
