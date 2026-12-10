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

        $sum = DB::table('bill_items')->where('bill_id', $billId)->where('voided', false)
            ->whereNotIn('status', ['menunggu', 'ditolak'])
            ->selectRaw('COALESCE(SUM(CASE WHEN product_id IS NOT NULL AND partner_id IS NULL THEN price*qty END),0) AS self_amount,
                COALESCE(SUM(CASE WHEN product_id IS NULL THEN price*qty END),0) AS other_amount,
                COALESCE(SUM(CASE WHEN partner_id IS NOT NULL THEN price*qty END),0) AS partner_amount')
            ->first();
        $self = (int) $sum->self_amount;
        $other = (int) $sum->other_amount;
        $partner = (int) $sum->partner_amount;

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

        $adjustments = (int) DB::table('bill_adjustments')->where('bill_id', $billId)->sum('amount');
        $gross = (int) $bill->table_amount + $self + $other + $partner;
        $discount = min($adjustments, $gross);
        $tax = (int) round(($gross - $discount) * (float) $this->settings->get('tax_pct', 0) / 100);

        DB::table('bills')->where('id', $billId)->update([
            'self_amount' => $self, 'other_amount' => $other, 'partner_amount' => $partner,
            'discount' => $discount, 'tax' => $tax, 'total' => $gross - $discount + $tax,
        ]);
    }
}
