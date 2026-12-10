<?php

declare(strict_types=1);

namespace App\Modules\Member\Services;

use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Beli paket jam main: uang diterima di depan dan dicatat sebagai kewajiban sampai jamnya dipakai.
 */
class HourPackService
{
    public function __construct(
        private readonly JournalService $journals,
        private readonly SettingsService $settings,
        private readonly WalletService $wallet,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function buy(int $memberId, int $packId, string $method, Staff $staff): array
    {
        $day = $this->journals->assertOpen();

        return DB::transaction(function () use ($memberId, $packId, $method, $staff, $day): array {
            $m = DB::table('members')->where('id', $memberId)->where('blocked', false)->lockForUpdate()->first()
                ?? throw DomainFail::notFound('Member tidak ditemukan atau diblokir.');
            $p = DB::table('hour_packs')->where('id', $packId)->where('active', true)->first() ?? throw DomainFail::notFound('Pilih paket jam.');
            $fee = $method === 'qris' ? Acc::mdrFee((int) $p->price, $this->settings->all()) : 0;
            $now = now();
            DB::table('hour_moves')->insert([
                'member_id' => $memberId, 'kind' => 'beli', 'minutes' => $p->minutes, 'value' => $p->price, 'pack_id' => $p->id,
                'note' => "Beli {$p->name} ({$method})", 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => $now,
            ]);
            if ($p->bonus_points > 0) {
                DB::table('loyalty_moves')->insert([
                    'member_id' => $memberId, 'kind' => 'belanja', 'points' => $p->bonus_points, 'note' => "Bonus {$p->name}", 'staff_id' => $staff->id, 'occurred_at' => $now,
                ]);
            }
            $this->journals->post($day, 'paket_jam', $memberId, "{$p->name} untuk {$m->nickname}", [
                [Acc::cashAccount($method), (int) $p->price - $fee, 0], [Acc::MDR, $fee, 0], [Acc::PREPAID, 0, (int) $p->price],
            ], $staff->id);
            $this->audit->record('beli_paket_jam', "{$m->nickname} {$p->name} Rp{$p->price}", $staff->id);

            return $this->wallet->hoursOf($memberId) + ['name' => $p->name, 'price' => (int) $p->price, 'minutes' => (int) $p->minutes, 'nickname' => $m->nickname, 'method' => $method];
        });
    }
}
