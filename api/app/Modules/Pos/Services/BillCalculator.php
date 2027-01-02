<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\DB;

/**
 * Menghitung ulang total tagihan terbuka: sewa meja, minuman sendiri, item lain, makanan tetangga,
 * diskon (termasuk diskon tier otomatis), dan pajak.
 */
class BillCalculator
{
    public function __construct(private readonly SettingsService $settings, private readonly WalletService $wallet) {}

    public function recalc(int $billId): void
    {
        $bill = DB::table('bills')->where('id', $billId)->first();
        if ($bill === null || $bill->status !== 'open') {
            return;
        }

        ['self' => $self, 'other' => $other, 'partner' => $partner] = $this->itemTotals($billId);

        // Diskon tier berlaku untuk sewa meja dan minuman sendiri, tidak untuk makanan tetangga.
        DB::table('bill_adjustments')->where('bill_id', $billId)->where('kind', 'tier')->delete();
        if ($bill->member_id !== null) {
            $tier = $this->wallet->tierFor($this->wallet->spendOf((int) $bill->member_id));
            $base = (int) $bill->table_amount + $self;
            if ($tier['disc'] > 0 && $base > 0) {
                DB::table('bill_adjustments')->insert([
                    'bill_id' => $billId, 'kind' => 'tier', 'label' => "Diskon {$tier['name']} {$tier['disc']}%",
                    'amount' => (int) round($base * $tier['disc'] / 100), 'member_id' => $bill->member_id,
                ]);
            }
        }

        $this->write($bill, $self, $other, $partner, fn (int $net): int => (int) round($net * (float) $this->settings->get('tax_pct', 0) / 100));
    }

    /**
     * Tagihan lunas yang satu pesanannya dihapus: diskon tier dan tarif pajaknya tetap seperti saat dibayar.
     *
     * @return object tagihan setelah dihitung ulang
     */
    public function shrinkPaid(int $billId): object
    {
        $bill = DB::table('bills')->where('id', $billId)->first();
        ['self' => $self, 'other' => $other, 'partner' => $partner] = $this->itemTotals($billId);
        $net = (int) $bill->total - (int) $bill->tax;
        $this->write($bill, $self, $other, $partner, fn (int $n): int => $net > 0 ? (int) round($n * (int) $bill->tax / $net) : 0);

        return DB::table('bills')->where('id', $billId)->first();
    }

    /**
     * @return array{self: int, other: int, partner: int}
     */
    private function itemTotals(int $billId): array
    {
        $sum = DB::table('bill_items')->where('bill_id', $billId)->where('voided', false)
            ->whereNotIn('status', ['menunggu', 'ditolak'])
            ->selectRaw('COALESCE(SUM(CASE WHEN product_id IS NOT NULL AND partner_id IS NULL THEN price*qty END),0) AS self_amount,
                COALESCE(SUM(CASE WHEN product_id IS NULL THEN price*qty END),0) AS other_amount,
                COALESCE(SUM(CASE WHEN partner_id IS NOT NULL THEN price*qty END),0) AS partner_amount')
            ->first();

        return ['self' => (int) $sum->self_amount, 'other' => (int) $sum->other_amount, 'partner' => (int) $sum->partner_amount];
    }

    /**
     * @param  callable(int): int  $taxOf  pajak dari nilai setelah diskon
     */
    private function write(object $bill, int $self, int $other, int $partner, callable $taxOf): void
    {
        $billId = (int) $bill->id;
        $adjustments = (int) DB::table('bill_adjustments')->where('bill_id', $billId)->sum('amount');
        $gross = (int) $bill->table_amount + $self + $other + $partner;
        $discount = min($adjustments, $gross);
        $tax = $taxOf($gross - $discount);

        DB::table('bills')->where('id', $billId)->update([
            'self_amount' => $self, 'other_amount' => $other, 'partner_amount' => $partner,
            'discount' => $discount, 'tax' => $tax, 'total' => $gross - $discount + $tax,
        ]);
    }
}
