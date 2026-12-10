<?php

declare(strict_types=1);

namespace App\Modules\Venue\Services;

use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Ubah pengaturan tempat. Hadiah juara tidak boleh berupa uang, voucher, saldo, atau nilai rupiah.
 */
class SettingsEditor
{
    private const MONEY = '/\brp\s*\d|\b(rupiah|uang|tunai|cash|voucher|saldo|transfer|deposit|ribu|juta)\b|\d[\d.,]{3,}/i';

    public function __construct(private readonly SettingsService $settings, private readonly AuditLogger $audit) {}

    public static function prizeIsMoney(?string $text): bool
    {
        return preg_match(self::MONEY, (string) $text) === 1;
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, int|float|string>
     */
    public function update(array $input): array
    {
        foreach (['prize_1', 'prize_2', 'prize_3'] as $k) {
            if (isset($input[$k]) && self::prizeIsMoney((string) $input[$k])) {
                throw new DomainFail('Hadiah tidak boleh berupa uang, voucher, saldo, atau nilai rupiah.', 422, 'validasi');
            }
        }
        $changed = [];
        DB::transaction(function () use ($input, &$changed): void {
            foreach ([...SettingsService::NUMERIC, ...SettingsService::TEXT] as $k) {
                if (! array_key_exists($k, $input)) {
                    continue;
                }
                if (in_array($k, SettingsService::NUMERIC, true) && ! is_numeric($input[$k])) {
                    throw new DomainFail("Nilai {$k} harus angka.", 422, 'validasi');
                }
                $this->settings->set($k, is_bool($input[$k]) ? (int) $input[$k] : (string) $input[$k]);
                $changed[] = $k;
            }
        });
        $this->audit->record('ubah_pengaturan', implode(',', array_diff($changed, ['qris_image', 'venue_logo'])));

        return $this->settings->all();
    }
}
