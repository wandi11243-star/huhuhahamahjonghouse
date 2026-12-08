<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Exceptions\DomainFail;
use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Bentuk tagihan lengkap untuk layar kasir dan meja.
 */
class BillViewBuilder
{
    public function __construct(private readonly SettingsService $settings, private readonly WalletService $wallet) {}

    /**
     * @return array<string, mixed>
     */
    public function make(int $id): array
    {
        $b = DB::table('bills as b')
            ->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')
            ->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
            ->leftJoin('staff as st', 'st.id', '=', 'b.staff_id')
            ->where('b.id', $id)
            ->first(['b.*', 'ts.started_at', 'ts.ended_at', 'ts.mode', 'ts.planned_min', 'ts.pricing', 'ts.table_id', 't.name as table_name', 'st.name as staff_name']);
        if ($b === null) {
            throw DomainFail::notFound('Tagihan tidak ditemukan.');
        }

        $items = DB::table('bill_items as i')->leftJoin('partners as p', 'p.id', '=', 'i.partner_id')
            ->where('i.bill_id', $id)->where('i.voided', false)->orderBy('i.id')->get(['i.*', 'p.name as partner_name']);
        $adjustments = DB::table('bill_adjustments as a')->leftJoin('staff as st', 'st.id', '=', 'a.approved_by')
            ->where('a.bill_id', $id)->orderBy('a.id')->get(['a.*', 'st.name as approved_name']);
        $payments = DB::table('payments as p')->leftJoin('members as m', 'm.id', '=', 'p.member_id')
            ->where('p.bill_id', $id)->orderBy('p.id')->get(['p.*', 'm.nickname']);

        $live = null;
        if ($b->session_id !== null && $b->ended_at === null) {
            $live = TablePricing::charge(
                ['mode' => $b->mode, 'planned_min' => (int) $b->planned_min, 'pricing' => $b->pricing],
                CarbonImmutable::parse($b->started_at, 'UTC'),
                CarbonImmutable::now('UTC'),
            );
        }

        $perPoint = (int) $this->settings->get('points_per_rp', 0);
        $pointBase = (int) $b->total - ($this->settings->get('points_on_partner') ? 0 : (int) $b->partner_amount);
        $row = (array) $b;
        unset($row['pricing']);

        return [
            ...$row,
            'table_lines' => json_decode((string) $b->table_lines, true) ?: [],
            'items' => $items->map(fn (object $r): array => (array) $r)->all(),
            'adjustments' => $adjustments->map(fn (object $r): array => (array) $r)->all(),
            'payments' => $payments->map(fn (object $r): array => (array) $r)->all(),
            'live' => $live,
            'game' => null,
            'dp_available' => [],
            'member' => $b->member_id === null ? null : $this->wallet->brief((int) $b->member_id),
            'seated' => [],
            'points_estimate' => $perPoint > 0 ? intdiv($pointBase, $perPoint) : 0,
        ];
    }
}
