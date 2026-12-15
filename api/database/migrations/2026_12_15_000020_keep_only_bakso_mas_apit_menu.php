<?php

declare(strict_types=1);

use Database\Seeders\BaksoMasApitSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Permintaan pemilik: menu yang dijual hanya makanan Bakso Mas Apit.
     * Menu sendiri (minuman, camilan) dan tetangga lain dihapus. Yang sudah pernah dipakai di tagihan,
     * stok, voucher, atau hadiah hanya disembunyikan supaya riwayat dan laporan tetap utuh.
     * Hadiah tukar poin untuk produk yang dihapus ikut dimatikan.
     * Dilewati pada database baru, dan bila menu Bakso Mas Apit belum ada (supaya tidak menyisakan menu kosong).
     */
    public function up(): void
    {
        if (! DB::table('staff')->exists()) {
            return;
        }
        $keep = DB::table('partners')->where('name', BaksoMasApitSeeder::PARTNER)->value('id');
        if ($keep === null || ! DB::table('products')->where('partner_id', $keep)->where('active', true)->exists()) {
            return;
        }

        DB::transaction(function () use ($keep): void {
            $drop = DB::table('products')->where(fn ($q) => $q->whereNull('partner_id')->orWhere('partner_id', '!=', $keep))->pluck('id')->all();
            DB::table('rewards')->whereIn('product_id', $drop)->update(['active' => false]);

            $used = collect(['bill_items', 'stock_moves', 'purchases', 'vouchers', 'rewards'])
                ->flatMap(fn (string $t) => DB::table($t)->whereIn('product_id', $drop)->distinct()->pluck('product_id'))
                ->unique()->all();
            DB::table('products')->whereIn('id', $drop)->whereNotIn('id', $used)->delete();
            DB::table('products')->whereIn('id', $used)->update(['active' => false, 'sold_out' => false]);

            foreach (DB::table('partners')->where('id', '!=', $keep)->pluck('id') as $partner) {
                $inUse = DB::table('products')->where('partner_id', $partner)->exists()
                    || DB::table('bill_items')->where('partner_id', $partner)->exists()
                    || DB::table('partner_settlements')->where('partner_id', $partner)->exists();
                $inUse
                    ? DB::table('partners')->where('id', $partner)->update(['active' => false])
                    : DB::table('partners')->where('id', $partner)->delete();
            }

            $live = DB::table('products')->where('active', true)->distinct()->pluck('category')->all();
            DB::table('menu_categories')->whereNotIn('name', $live)->delete();
        });
    }

    /**
     * Data yang dihapus tidak dikembalikan; pulihkan dari cadangan database bila perlu.
     */
    public function down(): void {}
};
