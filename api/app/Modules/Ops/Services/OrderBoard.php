<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Exceptions\DomainFail;
use App\Modules\Pos\Services\BillCalculator;
use App\Modules\Pos\Services\OrderItems;
use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\DB;

/**
 * Layar dapur, bar, dan tetangga: pesanan aktif, ubah status, dan terima atau tolak pesanan tamu.
 */
class OrderBoard
{
    public function __construct(
        private readonly SettingsService $settings,
        private readonly OrderItems $items,
        private readonly BillCalculator $calculator,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function list(?string $station, string $scope): array
    {
        $statuses = $scope === 'selesai' ? ['diantar', 'ditolak'] : ['menunggu', 'baru', 'proses', 'siap'];
        $rows = DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')->leftJoin('partners as p', 'p.id', '=', 'i.partner_id')
            ->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
            ->where('i.voided', false)->whereNotNull('i.product_id')->where('b.status', '!=', 'void')->whereIn('i.status', $statuses)->where('i.added_at', '>', now()->subDay())
            ->when($station !== null, fn ($q) => $q->where('i.station', $station))->orderBy('i.added_at')->orderBy('i.id')
            ->get(['i.id', 'i.bill_id', 'i.name', 'i.qty', 'i.note', 'i.options', 'i.status', 'i.station', 'i.source', 'i.added_at', 'i.ready_at', 'i.served_at', 'i.price',
                'i.partner_id', 'p.name as partner_name', 'p.phone as partner_phone', DB::raw('COALESCE(t.name, b.label) AS place'), 't.id as table_id',
                'i.sent_at', 'b.order_no', 'b.order_type', 'b.session_id', 'b.status as bill_status']);

        return ['rows' => $rows->all(), 'late_min' => (int) $this->settings->get('kitchen_late_min', 15), 'now' => now()->toIso8601String()];
    }

    /**
     * @param  list<int>  $ids
     */
    public function setStatus(array $ids, string $status): void
    {
        DB::transaction(function () use ($ids, $status): void {
            $at = now();
            foreach ($ids as $id) {
                $changed = DB::table('bill_items')->where('id', $id)->whereIn('status', ['baru', 'proses', 'siap'])
                    ->update($status === 'diantar' ? ['status' => 'diantar', 'served_at' => $at] : ['status' => $status]);
                if ($changed > 0 && $status !== 'proses') {
                    DB::table('bill_items')->where('id', $id)->whereNull('ready_at')->update(['ready_at' => $at]);
                }
            }
        });
    }

    /**
     * Pesanan tamu: diterima masuk dapur dan memotong stok, ditolak tidak ditagih.
     *
     * @param  list<int>  $ids
     */
    public function confirm(array $ids, bool $accept, string $reason): void
    {
        DB::transaction(function () use ($ids, $accept, $reason): void {
            $bills = [];
            foreach ($ids as $id) {
                $i = DB::table('bill_items as i')->leftJoin('products as p', 'p.id', '=', 'i.product_id')->where('i.id', $id)->where('i.status', 'menunggu')->where('i.voided', false)
                    ->lockForUpdate()->first(['i.*', 'p.stock']);
                if ($i === null) {
                    continue;
                }
                $bills[(int) $i->bill_id] = true;
                if (! $accept) {
                    DB::table('bill_items')->where('id', $i->id)->update(['status' => 'ditolak', 'note' => mb_substr($reason !== '' ? $reason : 'Ditolak staf', 0, 80)]);

                    continue;
                }
                if ($i->stock !== null && (int) $i->stock < (int) $i->qty) {
                    throw DomainFail::conflict("Stok {$i->name} tinggal {$i->stock}. Tolak atau ubah pesanannya.");
                }
                DB::table('bill_items')->where('id', $i->id)->update(['status' => 'baru', 'added_at' => now()]);
                if ($i->stock !== null) {
                    DB::table('products')->where('id', $i->product_id)->decrement('stock', (int) $i->qty);
                    $this->items->stockMove((int) $i->product_id, -(int) $i->qty, 'jual');
                }
            }
            foreach (array_keys($bills) as $billId) {
                $this->calculator->recalc($billId);
            }
        });
    }
}
