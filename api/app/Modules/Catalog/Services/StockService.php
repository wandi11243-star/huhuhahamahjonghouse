<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Services;

use App\Auth\SupervisorApproval;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Pos\Services\OrderItems;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Pembelian bahan dan koreksi stok, lengkap dengan jurnalnya.
 */
class StockService
{
    public function __construct(private readonly JournalService $journals, private readonly OrderItems $items, private readonly SupervisorApproval $approval, private readonly AuditLogger $audit) {}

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

    /**
     * Belanja yang salah catat: stok berkurang lagi, uangnya kembali ke kas atau bank, dan HPP dihitung tanpa belanja ini.
     *
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     */
    public function voidPurchase(int $id, string $reason, ?array $approval, Staff $staff): void
    {
        $this->approval->require($staff, $approval, 'Membatalkan belanja');
        $day = $this->journals->assertOpen();
        DB::transaction(function () use ($id, $reason, $staff, $day): void {
            $x = DB::table('purchases')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Belanja tidak ditemukan.');
            if ($x->voided_at !== null) {
                throw DomainFail::conflict('Belanja ini sudah dibatalkan.');
            }
            $p = DB::table('products')->where('id', $x->product_id)->lockForUpdate()->first();
            $left = (int) $p->stock - (int) $x->qty;
            if ($left < 0) {
                throw DomainFail::conflict("Stok {$p->name} tinggal {$p->stock}, sebagian belanja ini sudah terjual. Catat dulu belanja yang benar, lalu batalkan yang ini.");
            }
            $cost = $left > 0 ? max(0, (int) round(((int) $p->stock * (int) $p->cost - (int) $x->total) / $left)) : (int) $p->cost;
            DB::table('products')->where('id', $p->id)->update(['stock' => $left, 'cost' => $cost]);
            DB::table('purchases')->where('id', $id)->update(['voided_at' => now(), 'voided_by' => $staff->id, 'void_reason' => mb_substr($reason, 0, 255)]);
            $this->items->stockMove((int) $p->id, -(int) $x->qty, 'batal beli');
            $this->journals->reverse($day, 'pembelian', $id, 'batal_beli', "Batal beli {$p->name} {$x->qty} porsi: {$reason}");
            $this->audit->record('batal_belanja', "{$p->name} {$x->qty} porsi Rp{$x->total}: {$reason}", $staff->id);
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
