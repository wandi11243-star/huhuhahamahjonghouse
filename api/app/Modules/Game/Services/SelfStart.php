<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Pos\Services\PricingSnapshot;
use App\Modules\Pos\Services\TablePricing;
use App\Modules\Pos\Services\TableService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Pemain pertama yang scan QR memulai meja sendiri, tanpa menunggu kasir. Timer dan tagihan jam terbuka langsung jalan,
 * jadi dibatasi: kasir sudah membuka shift, meja tidak dipesan orang lain, dan satu member hanya boleh punya satu tagihan meja terbuka.
 */
class SelfStart
{
    /** Meja yang dipesan orang lain dalam waktu dekat tidak boleh dimulai sendiri. */
    private const RESERVED_WITHIN_MIN = 60;

    public function __construct(
        private readonly GameService $games,
        private readonly TableService $tables,
        private readonly PricingSnapshot $snapshots,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * Keterangan untuk layar meja yang belum dibuka. Tarif hanya dikirim bila meja boleh dimulai.
     *
     * @return array{allowed: bool, reason: string|null, rate: int|null, min_minutes: int|null}
     */
    public function offer(int $tableId, ?int $memberId): array
    {
        $reason = $this->blockedReason($tableId, $memberId);
        if ($reason !== null) {
            return ['allowed' => false, 'reason' => $reason, 'rate' => null, 'min_minutes' => null];
        }
        $pricing = $this->snapshots->build($tableId, null);

        return ['allowed' => true, 'reason' => null, 'rate' => TablePricing::rateAt(CarbonImmutable::now('UTC'), $pricing)['rate'], 'min_minutes' => (int) $pricing['min_rent']];
    }

    /**
     * Mulai meja lalu duduk. Bila pemain lain lebih dulu memulainya, cukup ikut duduk.
     */
    public function start(string $code, int $memberId): int
    {
        $table = $this->games->tableByCode($code);

        return DB::transaction(function () use ($table, $code, $memberId): int {
            DB::table('members')->where('id', $memberId)->lockForUpdate()->first(['id']);
            DB::table('venue_tables')->where('id', $table->id)->lockForUpdate()->first(['id']);
            if ($this->games->runningSession($table->id) === null) {
                $reason = $this->blockedReason($table->id, $memberId);
                if ($reason !== null) {
                    throw DomainFail::conflict($reason);
                }
                // Game rombongan sebelumnya ditutup pada jam timernya berhenti, supaya jam main mereka tidak menggelembung.
                $old = $this->leftover($table->id);
                if ($old !== null) {
                    $this->games->end((int) $old->id, [], CarbonImmutable::parse($old->session_ended_at, 'UTC'));
                }
                $nickname = (string) DB::table('members')->where('id', $memberId)->value('nickname');
                $this->tables->start($table->id, [
                    'mode' => 'terbuka', 'member_id' => $memberId, 'guest_name' => $nickname, 'reservation_id' => $this->reservation($table->id)->id ?? null,
                ], null);
                $this->audit->record('meja_dimulai_pemain', "{$table->name} oleh {$nickname}");
            }

            return $this->games->join($code, $memberId, null);
        });
    }

    private function blockedReason(int $tableId, ?int $memberId): ?string
    {
        if (! $this->settings->get('guest_start', 0)) {
            return 'Minta kasir membuka meja.';
        }
        if (! DB::table('shifts')->whereNull('closed_at')->exists()) {
            return 'Kasir belum membuka shift. Setelah shift dibuka, kamu bisa mulai sendiri dari sini.';
        }
        if ($this->games->liveGame($tableId) !== null && $this->leftover($tableId) === null) {
            return 'Masih ada game di meja ini. Minta kasir membuka meja.';
        }
        $reservation = $this->reservation($tableId);
        if ($reservation !== null && ($memberId === null || (int) $reservation->member_id !== $memberId)) {
            return 'Meja ini sudah dipesan. Tanya kasir untuk meja lain.';
        }
        if ($memberId !== null && DB::table('bills')->where('member_id', $memberId)->where('status', 'open')->whereNotNull('session_id')->exists()) {
            return 'Kamu masih punya tagihan meja yang belum selesai. Selesaikan dulu di kasir.';
        }

        return null;
    }

    /**
     * Game yang lupa diselesaikan padahal waktu mejanya sudah dihentikan kasir. Game acara tidak termasuk.
     */
    private function leftover(int $tableId): ?object
    {
        return DB::table('games as g')->join('table_sessions as ts', 'ts.id', '=', 'g.session_id')
            ->where('g.table_id', $tableId)->where('g.status', 'main')->whereNull('g.event_id')->whereNotNull('ts.ended_at')
            ->first(['g.id', 'ts.ended_at as session_ended_at']);
    }

    private function reservation(int $tableId): ?object
    {
        $now = CarbonImmutable::now('UTC');

        return DB::table('reservations')->where('table_id', $tableId)->where('status', 'aktif')
            ->where('start_at', '>=', $now->subHours(3))->where('start_at', '<=', $now->addMinutes(self::RESERVED_WITHIN_MIN))->orderBy('start_at')
            ->get(['id', 'member_id', 'start_at', 'duration_min'])
            ->first(fn (object $r): bool => CarbonImmutable::parse($r->start_at, 'UTC')->addMinutes((int) $r->duration_min)->gt($now));
    }
}
