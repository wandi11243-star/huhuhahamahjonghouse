<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Auth\SupervisorApproval;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Pos\Services\BillCalculator;
use App\Modules\Pos\Services\OrderItems;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Menghapus pesanan yang tidak jadi dibuat, misalnya tetangga kehabisan. Barisnya tetap ada di rekap dengan alasannya,
 * tetapi tidak lagi dihitung sebagai uang. Bila tagihannya sudah dibayar, uangnya dicatat sebagai pengembalian.
 */
class OrderRemoval
{
    public const REFUND = ['tunai', 'transfer', 'deposit'];

    public function __construct(
        private readonly BillCalculator $calculator,
        private readonly OrderItems $items,
        private readonly JournalService $journals,
        private readonly SupervisorApproval $approval,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  list<int>  $ids
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     * @return int uang yang harus dikembalikan ke tamu
     */
    public function remove(array $ids, string $reason, ?string $method, ?array $approval, Staff $staff): int
    {
        $paid = DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')->whereIn('i.id', $ids)->where('b.status', 'paid')->exists();
        if ($paid) {
            $this->approval->require($staff, $approval, 'Menghapus pesanan yang sudah dibayar');
            if (! in_array($method, self::REFUND, true)) {
                throw new DomainFail('Pesanan ini sudah dibayar. Pilih cara mengembalikan uangnya.', 422, 'pilih_pengembalian');
            }
        }

        return DB::transaction(function () use ($ids, $reason, $method, $staff): int {
            $rows = DB::table('bill_items')->whereIn('id', $ids)->where('voided', false)->whereNotNull('product_id')->lockForUpdate()->get();
            if ($rows->count() !== count(array_unique($ids))) {
                throw DomainFail::conflict('Pesanan ini sudah berubah. Muat ulang dulu.');
            }
            $refund = 0;
            foreach ($rows->groupBy('bill_id') as $billId => $list) {
                $bill = DB::table('bills')->where('id', $billId)->lockForUpdate()->first();
                if ($bill === null || $bill->status === 'void') {
                    throw DomainFail::conflict('Tagihannya sudah dibatalkan.');
                }
                foreach ($list as $i) {
                    $this->removeOne($i, $reason, $staff);
                }
                if ($bill->status === 'paid') {
                    $refund += $this->refund($bill, array_values($list->all()), $reason, (string) $method, $staff);
                } else {
                    $this->calculator->recalc((int) $billId);
                }
                $names = $list->map(fn (object $i): string => "{$i->qty}x {$i->name}")->implode(', ');
                $this->audit->record('hapus_pesanan', "tagihan #{$billId}: {$names}. {$reason}", $staff->id);
            }

            return $refund;
        });
    }

    private function removeOne(object $i, string $reason, Staff $staff): void
    {
        if (in_array($i->status, ['menunggu', 'ditolak'], true)) {
            throw DomainFail::conflict("{$i->name} belum diterima. Pakai tombol Tolak.");
        }
        if ($i->status === 'diantar') {
            throw DomainFail::conflict("{$i->name} sudah diantar, jadi tidak bisa dihapus dari sini.");
        }
        if ($i->settlement_id !== null) {
            throw DomainFail::conflict("{$i->name} sudah disetor ke tetangga, jadi tidak bisa dihapus.");
        }
        DB::table('bill_items')->where('id', $i->id)->update(['voided' => true, 'void_reason' => mb_substr($reason, 0, 255), 'voided_by' => $staff->id, 'voided_at' => now()]);
        if ($i->partner_id === null && DB::table('products')->where('id', $i->product_id)->value('stock') !== null) {
            DB::table('products')->where('id', $i->product_id)->increment('stock', (int) $i->qty);
            $this->items->stockMove((int) $i->product_id, (int) $i->qty, 'hapus pesanan');
        }
    }

    /**
     * Jurnalnya memakai rujukan tagihan yang sama, jadi bila tagihan ini nanti dibatalkan, pengembalian ini ikut dibalik.
     *
     * @param  list<object>  $removed
     */
    private function refund(object $old, array $removed, string $reason, string $method, Staff $staff): int
    {
        $day = $this->journals->assertOpen();
        $billId = (int) $old->id;
        $new = $this->calculator->shrinkPaid($billId);
        $refund = (int) $old->total - (int) $new->total;

        $member = null;
        if ($method === 'deposit') {
            $member = DB::table('payments')->where('bill_id', $billId)->where('method', 'deposit')->where('voided', false)->where('amount', '>', 0)->value('member_id')
                ?? throw DomainFail::conflict('Tagihan ini tidak dibayar dengan deposit. Pilih tunai atau transfer.');
        }

        $gross = $commission = $own = $cogs = 0;
        foreach ($removed as $i) {
            $value = (int) $i->price * (int) $i->qty;
            if ($i->partner_id === null) {
                $own += $value;
                $cogs += (int) $i->cost * (int) $i->qty;
            } else {
                $gross += $value;
                $commission += $value * (float) $i->commission_pct / 100;
            }
        }
        $commission = (int) round($commission);
        $this->journals->post($day, 'tagihan', $billId, "Hapus pesanan tagihan #{$billId}: {$reason}", [
            [Acc::UTANG_TETANGGA, $gross - $commission, 0],
            [Acc::KOMISI, $commission, 0],
            [Acc::MINUMAN, $own, 0],
            [Acc::PAJAK, (int) $old->tax - (int) $new->tax, 0],
            [Acc::DISKON, 0, (int) $old->discount - (int) $new->discount],
            [Acc::PERSEDIAAN, $cogs, 0],
            [Acc::HPP, 0, $cogs],
            [$method === 'deposit' ? Acc::DEPOSIT : Acc::cashAccount($method), 0, $refund],
        ], $staff->id);

        if ($refund > 0) {
            DB::table('payments')->insert([
                'bill_id' => $billId, 'method' => $method, 'amount' => -$refund, 'fee' => 0, 'member_id' => $member, 'payer_name' => 'Pengembalian',
                'shift_id' => DB::table('shifts')->where('staff_id', $staff->id)->whereNull('closed_at')->value('id'),
                'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
            if ($member !== null) {
                DB::table('deposit_moves')->insert(['member_id' => $member, 'kind' => 'batal', 'amount' => $refund, 'bill_id' => $billId,
                    'note' => mb_substr("Hapus pesanan: {$reason}", 0, 255), 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now()]);
            }
            $this->takeBackPoints($old, $new, $staff);
        }

        return $refund;
    }

    /** Poin belanja dari pesanan yang dihapus ditarik lagi, sebanding dengan nilai yang berkurang. */
    private function takeBackPoints(object $old, object $new, Staff $staff): void
    {
        $base = fn (object $b): int => (int) $b->total - ($this->settings->get('points_on_partner') ? 0 : (int) $b->partner_amount);
        if ($base($old) <= 0 || $base($new) >= $base($old)) {
            return;
        }
        $earned = DB::table('loyalty_moves')->where('bill_id', $old->id)->where('kind', 'belanja')->groupBy('member_id')->selectRaw('member_id, SUM(points) AS pts')->get();
        foreach ($earned as $e) {
            $take = (int) $e->pts - (int) floor((int) $e->pts * max(0, $base($new)) / $base($old));
            if ($take > 0) {
                DB::table('loyalty_moves')->insert(['member_id' => $e->member_id, 'kind' => 'belanja', 'points' => -$take, 'bill_id' => $old->id,
                    'note' => "Pesanan dihapus dari tagihan #{$old->id}", 'staff_id' => $staff->id, 'occurred_at' => now()]);
            }
        }
    }
}
