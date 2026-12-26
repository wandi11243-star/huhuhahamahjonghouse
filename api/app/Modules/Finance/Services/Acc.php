<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

/**
 * Kode akun sistem (lihat seeder) dan pembantu kecil untuk memilih akun kas.
 */
final class Acc
{
    public const KAS = '1-100';

    public const BANK = '1-110';

    public const PERSEDIAAN = '1-200';

    public const UTANG_TETANGGA = '2-100';

    public const DEPOSIT = '2-200';

    public const PAJAK = '2-300';

    public const DP = '2-400';

    public const PREPAID = '2-500';

    public const MODAL = '3-100';

    public const PRIVE = '3-200';

    public const SEWA = '4-100';

    public const MINUMAN = '4-200';

    public const KOMISI = '4-300';

    public const LAIN = '4-400';

    public const DISKON = '4-900';

    public const HPP = '5-100';

    public const SELISIH_STOK = '5-200';

    public const PROMOSI = '6-700';

    public const MDR = '6-800';

    public const BEBAN_LAIN = '6-900';

    public const SELISIH_KAS = '6-950';

    /**
     * Tunai masuk kas; selain itu (QRIS, transfer, EDC, bank) masuk bank.
     */
    public static function cashAccount(string $method): string
    {
        return $method === 'tunai' ? self::KAS : self::BANK;
    }

    /**
     * Biaya EDC: persen tetap dari nilai transaksi.
     *
     * @param  array<string, int|float|string>  $settings
     */
    public static function edcFee(int $amount, array $settings): int
    {
        return (int) round($amount * (float) ($settings['edc_fee_pct'] ?? 0) / 100);
    }

    /**
     * Biaya QRIS: gratis sampai batas tertentu, di atasnya persen dari nilai transaksi.
     *
     * @param  array<string, int|float|string>  $settings
     */
    public static function mdrFee(int $amount, array $settings): int
    {
        return $amount > (int) $settings['qris_mdr_free_upto']
            ? (int) round($amount * (float) $settings['qris_mdr_pct'] / 100)
            : 0;
    }
}
