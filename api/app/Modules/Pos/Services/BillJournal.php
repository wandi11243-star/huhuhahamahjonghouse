<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use Illuminate\Support\Facades\DB;

/**
 * Jurnal satu tagihan lunas: kas/bank/deposit masuk, pendapatan per jenis, utang tetangga + komisi, pajak, HPP.
 */
class BillJournal
{
    public function __construct(private readonly JournalService $journals) {}

    public function post(int $billId, string $day): ?int
    {
        $b = DB::table('bills')->where('id', $billId)->first();
        $items = DB::table('bill_items')->where('bill_id', $billId)->where('voided', false)->whereNotIn('status', ['menunggu', 'ditolak'])->get();
        $pays = DB::table('payments')->where('bill_id', $billId)->where('voided', false)->get();
        // Yang dibayar duluan sudah dijurnal saat uangnya diterima; di sini tinggal memindahkan titipannya.
        $advance = (int) $pays->where('advance', 1)->sum('amount');
        $pays = $pays->where('advance', 0);
        $promo = (int) DB::table('bill_adjustments')->where('bill_id', $billId)->whereIn('kind', ['reward', 'voucher'])->sum('amount');

        $partnerItems = $items->filter(fn (object $i): bool => $i->partner_id !== null);
        $partnerGross = (int) $partnerItems->sum(fn (object $i): int => (int) $i->price * (int) $i->qty);
        $commission = (int) round($partnerItems->sum(fn (object $i): float => (int) $i->price * (int) $i->qty * (float) $i->commission_pct / 100));
        $cogs = (int) $items->filter(fn (object $i): bool => $i->product_id !== null && $i->partner_id === null)
            ->sum(fn (object $i): int => (int) $i->cost * (int) $i->qty);
        $by = fn (string $method): int => (int) $pays->where('method', $method)->sum('amount');
        $fees = (int) $pays->sum('fee');
        $promoApplied = min($promo, (int) $b->discount);

        // Paket jam: yang dipakai adalah nilai menit prabayar; selisihnya dengan tarif meja masuk diskon.
        $jamValue = (int) DB::table('hour_moves')->where('bill_id', $billId)->where('kind', 'pakai')->sum(DB::raw('-value'));
        $jamAmount = $by('jam');

        return $this->journals->post($day, 'tagihan', $billId, "Tagihan #{$billId}".($b->label !== '' ? " {$b->label}" : ''), [
            [Acc::KAS, $by('tunai'), 0],
            [Acc::BANK, $by('qris') + $by('transfer') + $by('edc') - $fees, 0],
            [Acc::MDR, $fees, 0],
            [Acc::DEPOSIT, $by('deposit'), 0],
            [Acc::DP, $by('dp') + $advance, 0],
            [Acc::PREPAID, $jamValue, 0],
            [Acc::DISKON, (int) $b->discount - $promoApplied + ($jamAmount - $jamValue), 0],
            [Acc::PROMOSI, $promoApplied, 0],
            [Acc::SEWA, 0, (int) $b->table_amount],
            [Acc::MINUMAN, 0, (int) $b->self_amount],
            [Acc::LAIN, 0, (int) $b->other_amount],
            [Acc::UTANG_TETANGGA, 0, $partnerGross - $commission],
            [Acc::KOMISI, 0, $commission],
            [Acc::PAJAK, 0, (int) $b->tax],
            [Acc::HPP, $cogs, 0],
            [Acc::PERSEDIAAN, 0, $cogs],
        ]);
    }
}
