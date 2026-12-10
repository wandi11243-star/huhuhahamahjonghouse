<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Auth\SupervisorApproval;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Member\Services\WalletService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Potongan di tagihan: tukar poin langsung di kasir, pakai kode voucher, dan menghapus potongan.
 */
class BillAdjustments
{
    private const VOUCHER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function __construct(
        private readonly BillService $bills,
        private readonly BillCalculator $calculator,
        private readonly OrderItems $items,
        private readonly WalletService $wallet,
        private readonly SupervisorApproval $approval,
    ) {}

    public static function voucherCode(): string
    {
        $code = 'V';
        for ($i = 0; $i < 7; $i++) {
            $code .= self::VOUCHER_CHARS[random_int(0, strlen(self::VOUCHER_CHARS) - 1)];
        }

        return $code;
    }

    /**
     * Tukar poin jadi voucher yang langsung dipakai di tagihan ini.
     *
     * @return int id potongan
     */
    public function redeemReward(int $billId, int $rewardId, Staff $staff): int
    {
        return DB::transaction(function () use ($billId, $rewardId, $staff): int {
            $b = $this->bills->open($billId);
            if ($b->member_id === null) {
                throw DomainFail::conflict('Pilih member di tagihan ini dulu.');
            }
            DB::table('members')->where('id', $b->member_id)->lockForUpdate()->first();
            $r = DB::table('rewards')->where('id', $rewardId)->where('active', true)->first();
            if ($r === null) {
                throw DomainFail::notFound('Hadiah tidak ditemukan.');
            }
            if ($r->kind === 'jam') {
                throw DomainFail::conflict('Hadiah jam main masuk ke saldo jam member. Tukar dari halaman member, lalu bayar sewa meja dengan jam.');
            }
            $points = $this->wallet->pointsOf((int) $b->member_id);
            if ($points < $r->points) {
                throw DomainFail::conflict("Poin belum cukup: punya {$points}, butuh {$r->points}.");
            }

            $value = (int) $r->value;
            if ($r->kind === 'produk') {
                $value = $this->items->add($billId, (int) $r->product_id, 1, ['auto' => true])['price'];
            }
            $voucherId = DB::table('vouchers')->insertGetId([
                'code' => self::voucherCode(), 'member_id' => $b->member_id, 'name' => $r->name, 'kind' => $r->kind, 'value' => $value,
                'product_id' => $r->product_id, 'source' => 'tukar', 'points' => $r->points, 'status' => 'dipakai', 'bill_id' => $billId,
                'staff_id' => $staff->id, 'created_at' => now(), 'used_at' => now(),
            ]);
            $adjustmentId = DB::table('bill_adjustments')->insertGetId([
                'bill_id' => $billId, 'kind' => 'reward', 'label' => "Hadiah: {$r->name}", 'amount' => $value,
                'reward_id' => $r->id, 'voucher_id' => $voucherId, 'points' => $r->points, 'member_id' => $b->member_id,
            ]);
            DB::table('loyalty_moves')->insert([
                'member_id' => $b->member_id, 'kind' => 'tukar', 'points' => -$r->points, 'bill_id' => $billId,
                'note' => "Tukar: {$r->name}", 'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
            $this->calculator->recalc($billId);

            return $adjustmentId;
        });
    }

    public function applyVoucher(int $billId, string $code): void
    {
        DB::transaction(function () use ($billId, $code): void {
            $b = $this->bills->open($billId);
            $v = DB::table('vouchers')->where('code', Str::upper(trim($code)))->lockForUpdate()->first();
            if ($v === null) {
                throw DomainFail::notFound('Kode voucher tidak ditemukan.');
            }
            if ($v->status !== 'aktif') {
                throw DomainFail::conflict("Voucher ini sudah {$v->status}.");
            }
            if ($v->expires_at !== null && now()->gt($v->expires_at)) {
                throw DomainFail::conflict('Voucher ini sudah kedaluwarsa.');
            }
            if ($v->member_id !== null && $b->member_id !== null && (int) $v->member_id !== (int) $b->member_id) {
                throw DomainFail::conflict('Voucher ini milik member lain.');
            }
            if ($v->kind === 'jam') {
                throw DomainFail::conflict('Voucher jam main dipakai lewat saldo jam member.');
            }
            if ($v->member_id !== null && $b->member_id === null) {
                DB::table('bills')->where('id', $billId)->update(['member_id' => $v->member_id]);
            }
            $value = $v->kind === 'produk'
                ? $this->items->add($billId, (int) $v->product_id, 1, ['auto' => true])['price']
                : (int) $v->value;

            DB::table('vouchers')->where('id', $v->id)->update(['status' => 'dipakai', 'bill_id' => $billId, 'used_at' => now()]);
            DB::table('bill_adjustments')->insert([
                'bill_id' => $billId, 'kind' => 'voucher', 'label' => "Voucher: {$v->name}", 'amount' => $value,
                'voucher_id' => $v->id, 'member_id' => $v->member_id,
            ]);
            $this->calculator->recalc($billId);
        });
    }

    /**
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     */
    public function remove(int $billId, int $adjustmentId, ?array $approval, Staff $staff): void
    {
        $this->bills->open($billId);
        $a = DB::table('bill_adjustments')->where('id', $adjustmentId)->where('bill_id', $billId)->first();
        if ($a === null) {
            throw DomainFail::notFound('Potongan tidak ditemukan.');
        }
        if ($a->kind === 'tier') {
            throw DomainFail::conflict('Diskon tier otomatis dari status member.');
        }
        if ($a->kind === 'diskon') {
            $this->approval->require($staff, $approval, 'Mengubah diskon');
        }

        DB::transaction(function () use ($billId, $adjustmentId, $a, $staff): void {
            DB::table('bill_adjustments')->where('id', $adjustmentId)->delete();
            if ($a->kind === 'reward') {
                DB::table('loyalty_moves')->insert([
                    'member_id' => $a->member_id, 'kind' => 'batal', 'points' => $a->points, 'bill_id' => $billId,
                    'note' => 'Batal tukar: '.str_replace('Hadiah: ', '', $a->label), 'staff_id' => $staff->id, 'occurred_at' => now(),
                ]);
                if ($a->voucher_id !== null) {
                    DB::table('vouchers')->where('id', $a->voucher_id)->update(['status' => 'batal']);
                }
            }
            if ($a->kind === 'voucher' && $a->voucher_id !== null) {
                DB::table('vouchers')->where('id', $a->voucher_id)->update(['status' => 'aktif', 'bill_id' => null, 'used_at' => null]);
            }
            $this->calculator->recalc($billId);
        });
    }
}
