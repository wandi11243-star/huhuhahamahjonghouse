<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Auth\SupervisorApproval;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Batalkan tagihan (terbuka atau lunas): stok kembali, jurnal dibalik, deposit/jam/DP/poin dikembalikan.
 */
class VoidService
{
    public function __construct(
        private readonly SupervisorApproval $approval,
        private readonly JournalService $journals,
        private readonly OrderItems $items,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     */
    public function void(int $billId, string $reason, ?array $approval, Staff $staff): void
    {
        $approver = $this->approval->require($staff, $approval, 'Membatalkan tagihan');

        DB::transaction(function () use ($billId, $reason, $staff, $approver): void {
            $b = DB::table('bills')->where('id', $billId)->lockForUpdate()->first();
            if ($b === null) {
                throw DomainFail::notFound('Tagihan tidak ditemukan.');
            }
            if ($b->status === 'void') {
                throw DomainFail::conflict('Tagihan ini sudah dibatalkan.');
            }
            if ($b->session_id !== null && DB::table('table_sessions')->where('id', $b->session_id)->value('ended_at') === null) {
                throw DomainFail::conflict('Akhiri waktu meja dulu.');
            }
            if (DB::table('bill_items')->where('bill_id', $billId)->where('voided', false)->whereNotNull('settlement_id')->exists()) {
                throw DomainFail::conflict('Makanan tetangga di tagihan ini sudah disetor. Selesaikan dengan tetangga, lalu koreksi lewat jurnal manual.');
            }

            $at = now();
            $sid = $staff->id;

            foreach (DB::table('bill_items')->where('bill_id', $billId)->where('voided', false)->whereNotNull('product_id')
                ->whereNull('partner_id')->where('status', '!=', 'menunggu')->get() as $i) {
                if (DB::table('products')->where('id', $i->product_id)->value('stock') !== null) {
                    DB::table('products')->where('id', $i->product_id)->increment('stock', (int) $i->qty);
                    $this->items->stockMove((int) $i->product_id, (int) $i->qty, 'batal tagihan');
                }
            }

            // Poin yang dipakai menukar hadiah di tagihan ini dikembalikan.
            $used = DB::table('loyalty_moves')->where('bill_id', $billId)->whereIn('kind', ['tukar', 'batal'])
                ->groupBy('member_id')->selectRaw('member_id, SUM(points) as pts')->get();
            foreach ($used as $u) {
                if ((int) $u->pts < 0) {
                    DB::table('loyalty_moves')->insert([
                        'member_id' => $u->member_id, 'kind' => 'batal', 'points' => -(int) $u->pts, 'bill_id' => $billId,
                        'note' => "Batal tagihan #{$billId}", 'staff_id' => $sid, 'occurred_at' => $at,
                    ]);
                }
            }
            // Tagihan terbuka bisa sudah dibayar sebagian (bayar duluan); uangnya ikut dikembalikan.
            if ($b->status === 'paid' || DB::table('payments')->where('bill_id', $billId)->where('voided', false)->exists()) {
                $day = $this->journals->assertOpen();
                $this->journals->reverse($day, 'tagihan', $billId, 'batal_tagihan', "Batal tagihan #{$billId}: {$reason}");
                $this->journals->reverse($day, PaymentService::ADVANCE, $billId, 'batal_tagihan', "Batal bayar duluan tagihan #{$billId}: {$reason}");

                foreach (DB::table('payments')->where('bill_id', $billId)->where('method', 'deposit')->where('voided', false)->get() as $d) {
                    DB::table('deposit_moves')->insert([
                        'member_id' => $d->member_id, 'kind' => 'batal', 'amount' => $d->amount, 'bill_id' => $billId,
                        'note' => mb_substr($reason, 0, 255), 'business_day' => $day, 'staff_id' => $sid, 'occurred_at' => $at,
                    ]);
                }
                foreach (DB::table('hour_moves')->where('bill_id', $billId)->where('kind', 'pakai')->get() as $h) {
                    DB::table('hour_moves')->insert([
                        'member_id' => $h->member_id, 'kind' => 'batal', 'minutes' => -$h->minutes, 'value' => -$h->value, 'bill_id' => $billId,
                        'note' => mb_substr($reason, 0, 255), 'business_day' => $day, 'staff_id' => $sid, 'occurred_at' => $at,
                    ]);
                }
                foreach (DB::table('payments')->where('bill_id', $billId)->where('method', 'dp')->where('voided', false)->pluck('reservation_id') as $rid) {
                    DB::table('reservations')->where('id', $rid)->update(['dp_status' => 'dibayar']);
                }
                DB::table('payments')->where('bill_id', $billId)->update(['voided' => true]);

                $earned = DB::table('loyalty_moves')->where('bill_id', $billId)->where('kind', 'belanja')
                    ->groupBy('member_id')->selectRaw('member_id, SUM(points) as pts')->get();
                foreach ($earned as $e) {
                    DB::table('loyalty_moves')->insert([
                        'member_id' => $e->member_id, 'kind' => 'batal', 'points' => -(int) $e->pts, 'bill_id' => $billId,
                        'note' => "Batal tagihan #{$billId}", 'staff_id' => $sid, 'occurred_at' => $at,
                    ]);
                }
            }

            $voucherIds = fn (string $kind) => DB::table('bill_adjustments')->where('bill_id', $billId)->where('kind', $kind)->whereNotNull('voucher_id')->pluck('voucher_id');
            DB::table('vouchers')->whereIn('id', $voucherIds('voucher'))->update(['status' => 'aktif', 'bill_id' => null, 'used_at' => null]);
            DB::table('vouchers')->whereIn('id', $voucherIds('reward'))->update(['status' => 'batal']);

            DB::table('bills')->where('id', $billId)->update([
                'status' => 'void', 'void_reason' => mb_substr($reason, 0, 255),
                'business_day' => $b->business_day ?? $this->settings->today(),
            ]);
            $this->audit->record('batal_tagihan', "#{$billId} Rp{$b->total} ({$b->status}): {$reason}".($approver !== $sid ? ' disetujui supervisor' : ''), $sid);
        });
    }
}
