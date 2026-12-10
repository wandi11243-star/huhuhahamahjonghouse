<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Services;

use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Pos\Services\OrderItems;
use Illuminate\Support\Facades\DB;

/**
 * Pembelian bahan dan koreksi stok, lengkap dengan jurnalnya.
 */
class StockService
{
    public function __construct(private readonly JournalService $journals, private readonly OrderItems $items) {}

    /**
     * @return int harga pokok rata-rata baru per porsi
     */
    public function purchase(int $productId, int $qty, int $total, string $method, string $supplier, Staff $staff): int
    {
        $day = $this->journals->assertOpen();

        return DB::transaction(function () use ($productId, $qty, $total, $method, $supplier, $staff, $day): int {
            $p = DB::table('products')->where('id', $productId)->whereNull('partner_id')->where('active', true)->lockForUpdate()->first();
            if ($p === null) {
                throw DomainFail::notFound('Pilih minuman atau bahan milik sendiri.');
            }
            $stock = max(0, (int) $p->stock);
            $cost = (int) round(($stock * (int) $p->cost + $total) / ($stock + $qty));
            $id = DB::table('purchases')->insertGetId([
                'product_id' => $p->id, 'qty' => $qty, 'unit_cost' => (int) round($total / $qty), 'total' => $total, 'method' => $method,
                'supplier' => $supplier, 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
            DB::table('products')->where('id', $p->id)->update(['stock' => $stock + $qty, 'cost' => $cost, 'sold_out' => false]);
            $this->items->stockMove((int) $p->id, $qty, 'beli');
            $this->journals->post($day, 'pembelian', $id, "Beli {$p->name} {$qty} porsi".($supplier !== '' ? " dari {$supplier}" : ''), [
                [Acc::PERSEDIAAN, $total, 0], [Acc::cashAccount($method === 'bank' ? 'bank' : 'tunai'), 0, $total],
            ]);

            return $cost;
        });
    }

    public function adjust(int $productId, int $qty, string $reason): void
    {
        $day = $this->journals->assertOpen();
        DB::transaction(function () use ($productId, $qty, $reason, $day): void {
            $p = DB::table('products')->where('id', $productId)->whereNotNull('stock')->lockForUpdate()->first();
            if ($p === null) {
                throw DomainFail::conflict('Produk ini tidak memakai stok.');
            }
            DB::table('products')->where('id', $productId)->update(['stock' => (int) $p->stock + $qty]);
            $this->items->stockMove($productId, $qty, $reason);
            $value = abs($qty) * (int) $p->cost;
            $this->journals->post($day, 'stok', $productId, "{$reason}: {$p->name} ".($qty > 0 ? '+' : '').$qty, $qty < 0
                ? [[Acc::SELISIH_STOK, $value, 0], [Acc::PERSEDIAAN, 0, $value]]
                : [[Acc::PERSEDIAAN, $value, 0], [Acc::SELISIH_STOK, 0, $value]]);
        });
    }
}
