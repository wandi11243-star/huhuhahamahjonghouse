<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Modules\Venue\Services\SettingsService;
use App\Support\BusinessDay;
use Illuminate\Support\Facades\DB;

/**
 * Laporan penjualan satu rentang hari usaha (omzet, metode bayar, deposit, jam ramai, meja, menu, staf, dan lainnya).
 * Termasuk peta panas pemakaian meja per jam (rentang sampai 31 hari).
 */
class SalesReport
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * @return array<string, mixed>
     */
    public function make(string $from, string $to, bool $withPrev = true): array
    {
        $s = $this->settings->all();
        $cutoff = (int) $s['day_cutoff'];
        $days = $this->daysBetween($from, $to);
        $paid = fn () => DB::table('bills')->where('status', 'paid')->whereBetween('business_day', [$from, $to]);
        $items = fn () => DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')
            ->where('i.voided', false)->where('b.status', 'paid')->whereBetween('b.business_day', [$from, $to]);

        $totals = (array) DB::table('bills')->where('status', 'paid')->whereBetween('business_day', [$from, $to])->selectRaw(
            'COUNT(*) AS bills, COALESCE(SUM(table_amount),0) AS tables, COALESCE(SUM(table_minutes),0) AS minutes,
             COALESCE(SUM(self_amount),0) AS self, COALESCE(SUM(other_amount),0) AS other, COALESCE(SUM(partner_amount),0) AS partner,
             COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(tax),0) AS tax, COALESCE(SUM(total),0) AS total,
             COALESCE(SUM(member_id IS NOT NULL),0) AS member_bills,
             COALESCE(SUM(CASE WHEN member_id IS NOT NULL THEN total END),0) AS member_total',
        )->first();
        $totals = array_map('intval', $totals);
        $totals['avg'] = $totals['bills'] > 0 ? (int) round($totals['total'] / $totals['bills']) : 0;

        $byMethod = DB::table('payments')->where('voided', false)->whereBetween('business_day', [$from, $to])
            ->groupBy('method')->selectRaw('method, COUNT(*) AS n, SUM(amount) AS amount, SUM(fee) AS fee')->get();

        $deposit = (array) DB::table('deposit_moves')->whereBetween('business_day', [$from, $to])->selectRaw(
            "COALESCE(SUM(CASE WHEN kind='topup' THEN amount END),0) AS topup,
             COALESCE(SUM(CASE WHEN kind='bonus' THEN amount END),0) AS bonus,
             COALESCE(SUM(CASE WHEN kind='bayar' THEN -amount END),0) AS used,
             COALESCE(SUM(CASE WHEN kind='refund' THEN -amount END),0) AS refund,
             COALESCE(SUM(CASE WHEN kind='topup' AND method='tunai' THEN amount END),0) AS topup_tunai,
             COALESCE(SUM(CASE WHEN kind='topup' AND method='qris' THEN amount END),0) AS topup_qris",
        )->first();
        $deposit = array_map('intval', $deposit);
        $deposit['outstanding'] = (int) DB::table('deposit_moves')->sum('amount');
        $deposit['members'] = DB::query()->fromSub(DB::table('deposit_moves')->groupBy('member_id')->havingRaw('SUM(amount) > 0')->select('member_id'), 'x')->count();

        $series = $paid()->groupBy('business_day')->selectRaw(
            'business_day AS day, COUNT(*) AS bills, SUM(total) AS total, SUM(table_amount) AS tables, SUM(self_amount+other_amount+partner_amount) AS fnb',
        )->get()->keyBy('day');

        $hours = $paid()->groupByRaw('HOUR(DATE_ADD(paid_at, INTERVAL 7 HOUR))')
            ->selectRaw('HOUR(DATE_ADD(paid_at, INTERVAL 7 HOUR)) AS hour, COUNT(*) AS bills, SUM(total) AS total')
            ->orderBy('hour')->get();

        $capacity = count($days) * (int) $s['open_hours'] * 60;
        $tables = DB::table('venue_tables as t')
            ->leftJoin('table_sessions as ts', 'ts.table_id', '=', 't.id')
            ->leftJoin('bills as b', function ($j) use ($from, $to): void {
                $j->on('b.session_id', '=', 'ts.id')->where('b.status', 'paid')->whereBetween('b.business_day', [$from, $to]);
            })
            ->where('t.active', true)->groupBy('t.id', 't.name', 't.sort')->orderBy('t.sort')->orderBy('t.id')
            ->selectRaw('t.id, t.name, COUNT(b.id) AS sessions, COALESCE(SUM(b.table_minutes),0) AS minutes, COALESCE(SUM(b.table_amount),0) AS revenue')
            ->get()->map(fn (object $t): array => (array) $t + ['utilization' => $capacity > 0 ? (int) round($t->minutes / $capacity * 100) : 0]);

        $itemRows = $items()->groupBy('i.name', 'i.category', 'i.partner_id', 'i.product_id')->orderByDesc('sales')
            ->selectRaw('i.name, i.category, i.partner_id IS NOT NULL AS partner, i.product_id IS NULL AS custom, SUM(i.qty) AS qty, SUM(i.price*i.qty) AS sales, SUM(i.cost*i.qty) AS cost')->get();

        $byStaff = DB::table('bills as b')->leftJoin('staff as st', 'st.id', '=', 'b.staff_id')
            ->where('b.status', 'paid')->whereBetween('b.business_day', [$from, $to])->groupBy('b.staff_id', 'st.name')->orderByDesc('total')
            ->selectRaw("COALESCE(st.name,'-') AS name, COUNT(*) AS bills, SUM(b.total) AS total")->get();

        [$rs] = BusinessDay::range($from, $cutoff);
        [, $re] = BusinessDay::range($to, $cutoff);
        $sessionBills = fn () => $paid()->whereNotNull('session_id');

        $report = [
            'from' => $from, 'to' => $to, 'days' => count($days), 'totals' => $totals, 'by_method' => $byMethod, 'deposit' => $deposit,
            'series' => array_map(fn (string $d): array => $series->has($d) ? (array) $series[$d] : ['day' => $d, 'bills' => 0, 'total' => 0, 'tables' => 0, 'fnb' => 0], $days),
            'hours' => $hours, 'items' => $itemRows, 'by_staff' => $byStaff, 'tables' => $tables,
            'new_members' => DB::table('members')->where('created_at', '>=', $rs)->where('created_at', '<', $re)->count(),
            'rounds' => DB::table('games')->where('status', 'selesai')->where('ended_at', '>=', $rs)->where('ended_at', '<', $re)->count(),
            'hands' => DB::table('hands')->where('status', '!=', 'batal')->whereIn('kind', ['menang', 'seri'])->where('occurred_at', '>=', $rs)->where('occurred_at', '<', $re)->count(),
            'voids' => DB::table('bills')->where('status', 'void')->whereBetween('business_day', [$from, $to])->selectRaw('COUNT(*) AS n, COALESCE(SUM(total),0) AS total')->first(),
            'modes' => $sessionBills()->groupBy('table_mode')->selectRaw("COALESCE(table_mode,'terbuka') AS mode, COUNT(*) AS n, SUM(table_amount) AS amount, SUM(table_minutes) AS minutes")->get(),
            'types' => $sessionBills()->groupBy('table_type')->selectRaw("COALESCE(table_type,'-') AS type, COUNT(*) AS n, SUM(table_amount) AS amount, SUM(table_minutes) AS minutes")->get(),
            'happy_hour' => (int) $paid()->where('table_hh', true)->sum('table_amount'),
            'categories' => $items()->groupBy('i.category')->orderByDesc('sales')->selectRaw('i.category, SUM(i.qty) AS qty, SUM(i.price*i.qty) AS sales')->get(),
            'source' => $items()->groupBy('i.source')->selectRaw('i.source, COUNT(*) AS n, SUM(i.price*i.qty) AS sales')->get(),
            'slow' => DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')->whereNotNull('i.ready_at')
                ->whereBetween('b.business_day', [$from, $to])->groupBy('i.name')->orderByDesc('minutes')->limit(5)
                ->selectRaw('i.name, COUNT(*) AS n, ROUND(AVG(TIMESTAMPDIFF(SECOND, i.added_at, i.ready_at) / 60)) AS minutes')->get(),
            'unsold' => DB::table('products')->where('active', true)->whereNull('partner_id')->whereNotIn('id', $items()->whereNotNull('i.product_id')->select('i.product_id'))->pluck('name'),
            'reservations' => DB::table('reservations')->where('start_at', '>=', $rs)->where('start_at', '<', $re)->selectRaw(
                "COUNT(*) AS n, COALESCE(SUM(status='datang'),0) AS came, COALESCE(SUM(status='tidak_datang'),0) AS noshow, COALESCE(SUM(status='batal'),0) AS cancelled",
            )->first(),
            'shifts' => DB::table('shifts as sh')->join('staff as st', 'st.id', '=', 'sh.staff_id')
                ->where('sh.opened_at', '>=', $rs)->where('sh.opened_at', '<', $re)->orderBy('sh.id')->get(['sh.*', 'st.name as staff_name']),
            'fnb_month' => $this->fnbMonth($to),
            'open_hours' => (int) $s['open_hours'],
            'heat' => $this->heat($days, $cutoff),
            'prev' => null,
        ];
        if ($withPrev) {
            $len = count($days);
            $report['prev'] = $this->make(BusinessDay::addDays($from, -$len), BusinessDay::addDays($from, -1), false)['totals'];
        }

        return $report;
    }

    /**
     * Peta panas: persen meja terpakai per jam per hari usaha (hanya untuk rentang sampai 31 hari).
     *
     * @param  list<string>  $days
     * @return list<array{day: string, hours: list<int>}>
     */
    private function heat(array $days, int $cutoff): array
    {
        if ($days === [] || count($days) > 31) {
            return [];
        }
        [$rs] = BusinessDay::range($days[0], $cutoff);
        [, $re] = BusinessDay::range($days[count($days) - 1], $cutoff);
        $now = now()->getTimestamp();
        $sessions = DB::table('table_sessions')->where('started_at', '<', $re)->whereRaw('COALESCE(ended_at, UTC_TIMESTAMP(3)) > ?', [$rs])
            ->get(['started_at', 'ended_at'])->map(fn (object $s): array => [
                strtotime($s->started_at.' UTC'), $s->ended_at !== null ? strtotime($s->ended_at.' UTC') : $now,
            ])->all();
        $tables = DB::table('venue_tables')->where('active', true)->count();

        return array_map(function (string $d) use ($cutoff, $sessions, $tables): array {
            $start = BusinessDay::range($d, $cutoff)[0]->getTimestamp();
            $hours = [];
            for ($k = 0; $k < 24; $k++) {
                $hs = $start + $k * 3600;
                $used = 0;
                foreach ($sessions as [$a, $b]) {
                    $used += max(0, min($hs + 3600, $b) - max($hs, $a));
                }
                $hours[] = $tables > 0 ? (int) round($used / (3600 * $tables) * 100) : 0;
            }

            return ['day' => $d, 'hours' => $hours];
        }, $days);
    }

    /**
     * Penjualan makanan-minuman satu bulan, dasar pembebasan pajak daerah bila omzet kecil.
     *
     * @return array{month: string, value: int}
     */
    private function fnbMonth(string $to): array
    {
        $month = substr($to, 0, 7);
        $value = (int) DB::table('bills')->where('status', 'paid')->where('business_day', 'like', "{$month}-%")
            ->sum(DB::raw('self_amount + other_amount + partner_amount'));

        return ['month' => $month, 'value' => $value];
    }

    /**
     * @return list<string>
     */
    private function daysBetween(string $from, string $to): array
    {
        $out = [];
        for ($d = $from; $d <= $to && count($out) < 400; $d = BusinessDay::addDays($d, 1)) {
            $out[] = $d;
        }

        return $out;
    }
}
