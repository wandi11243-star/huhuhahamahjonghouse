<?php

declare(strict_types=1);

namespace App\Modules\Admin\Services;

use App\Auth\Access;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Finance\Services\SalesReport;
use App\Modules\Game\Services\Standings;
use App\Modules\Pos\Services\TablePricing;
use App\Modules\Venue\Services\SettingsService;
use App\Support\BusinessDay;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Beranda pemilik, angka kecil di menu samping, dan daftar "perlu dicek" untuk uang.
 */
class Dashboard
{
    public function __construct(
        private readonly SettingsService $settings,
        private readonly SalesReport $sales,
        private readonly Standings $standings,
    ) {}

    /**
     * @param  string  $period  hari, kemarin, 7, bulan, atau satu bulan tertentu (YYYY-MM)
     * @return array<string, mixed>
     */
    public function make(string $period, Staff $staff): array
    {
        $s = $this->settings->all();
        $cutoff = (int) $s['day_cutoff'];
        $d0 = $this->settings->today();
        [$from, $to] = match ($period) {
            'kemarin' => [BusinessDay::addDays($d0, -1), BusinessDay::addDays($d0, -1)],
            '7' => [BusinessDay::addDays($d0, -6), $d0],
            'bulan' => [substr($d0, 0, 7).'-01', $d0],
            'hari' => [$d0, $d0],
            default => $this->month($period, $d0),
        };
        $perms = Access::perms($staff);
        $canSeeSales = $perms === null || ($staff->role === 'kasir' && $perms['laporan'] >= Access::VIEW);
        $sales = $canSeeSales && ($staff->role === 'owner' || ($from === $d0 && $to === $d0)) ? $this->sales->make($from, $to) : null;
        $weekAgo = $canSeeSales && $period === 'hari' ? $this->sales->make(BusinessDay::addDays($d0, -7), BusinessDay::addDays($d0, -7), false)['totals'] : null;
        [$rs] = BusinessDay::range($from, $cutoff);
        [, $re] = BusinessDay::range($to, $cutoff);
        $now = CarbonImmutable::now('UTC');

        $running = DB::table('table_sessions')->whereNull('ended_at')->get();
        $heat = (array) ($sales['heat'] ?? []);
        $hours = array_map(fn (int $h): array => ['hour' => ($h + $cutoff) % 24, 'v' => $heat === [] ? 0 : (int) round(array_sum(array_map(fn (array $d): int => $d['hours'][$h], $heat)) / count($heat))], range(0, 23));
        usort($hours, fn (array $a, array $b): int => $b['v'] <=> $a['v']);

        return [
            'period' => $period, 'from' => $from, 'to' => $to, 'sales' => $sales, 'week_ago' => $weekAgo,
            'now' => [
                'running' => $running->count(), 'tables' => DB::table('venue_tables')->where('active', true)->count(), 'soon' => $this->alarmCount($running, (int) $s['alarm_min']),
                'reservations' => DB::table('reservations')->where('status', 'aktif')->where('start_at', '>=', $now->subHour())->where('start_at', '<', BusinessDay::range($d0, $cutoff)[1])->count(),
                'late' => $this->lateCount((int) $s['kitchen_late_min'], ['baru', 'proses', 'siap']),
                'pending_orders' => DB::table('bill_items')->where('status', 'menunggu')->where('voided', false)->count(), 'queue' => $this->queueCount($d0),
            ],
            'occupancy' => $heat === [] ? 0 : (int) round(array_sum(array_map(fn (array $d): int => array_sum(array_slice($d['hours'], 10, 14)), $heat)) / (count($heat) * 14)),
            'busiest' => array_values(array_filter(array_slice($hours, 0, 3), fn (array $h): bool => $h['v'] > 0)),
            'vouchers' => DB::table('vouchers')->where('status', 'aktif')->count(),
            'next_event' => DB::table('events as e')->whereIn('e.status', ['daftar', 'main'])->orderBy('e.starts_at')
                ->selectRaw("e.id, e.name, e.starts_at, e.kind, (SELECT COUNT(*) FROM event_players p WHERE p.event_id = e.id AND p.status != 'batal') AS players")->first(),
            'games' => DB::table('games')->where('status', 'selesai')->where('ended_at', '>=', $rs)->where('ended_at', '<', $re)
                ->selectRaw('COUNT(*) AS games, (SELECT COUNT(DISTINCT gs.member_id) FROM game_seats gs JOIN games g2 ON g2.id = gs.game_id WHERE g2.started_at >= ? AND g2.started_at < ?) AS players', [$rs, $re])->first(),
            'board' => array_slice($this->standings->boards()['malam'], 0, 3),
            'alerts' => [
                'pending_hands' => DB::table('hands')->where('status', 'tunda')->count(),
                'low_stock' => DB::table('products')->where('active', true)->whereNotNull('stock')->whereColumn('stock', '<=', 'low_stock')->count(),
            ],
            'checklist' => $this->checklist($s),
        ];
    }

    /**
     * Rentang satu bulan (YYYY-MM). Bulan berjalan berhenti di hari ini.
     *
     * @return array{0: string, 1: string}
     */
    private function month(string $month, string $today): array
    {
        $first = $month.'-01';
        if ($first > $today) {
            throw new DomainFail('Bulan itu belum berjalan.', 422, 'validasi');
        }
        $last = CarbonImmutable::parse($first, 'UTC')->endOfMonth()->format('Y-m-d');

        return [$first, min($last, $today)];
    }

    /**
     * @return array<string, mixed>
     */
    public function badges(Staff $staff): array
    {
        $kitchenLate = (int) $this->settings->get('kitchen_late_min', 15);

        return [
            'calls' => DB::table('table_calls')->whereNull('done_at')->count(),
            'pending' => DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')->where('i.status', 'menunggu')->where('i.voided', false)->where('b.status', 'open')->count(),
            'late' => $this->lateCount($kitchenLate, ['baru', 'proses']),
            'hands' => DB::table('hands')->where('status', 'tunda')->count(),
            'queue' => $this->queueCount($this->settings->today()),
            'alarm' => $this->alarmCount(DB::table('table_sessions')->whereNull('ended_at')->where('mode', '!=', 'terbuka')->get(), (int) $this->settings->get('alarm_min', 10)),
            'shift' => DB::table('shifts')->where('staff_id', $staff->id)->whereNull('closed_at')->first(['id', 'opened_at']),
        ];
    }

    /**
     * Hal yang perlu dicek pemilik: diskon besar, batal, refund, selisih kas, stok, DP menggantung, tagihan basi.
     *
     * @return array<string, mixed>
     */
    public function moneyChecks(int $days): array
    {
        $s = $this->settings->all();
        $d0 = $this->settings->today();
        $from = BusinessDay::addDays($d0, -($days - 1));
        [$rs] = BusinessDay::range($from, (int) $s['day_cutoff']);
        $place = 'COALESCE(t.name, b.label)';

        $discounts = DB::table('bill_adjustments as a')->join('bills as b', 'b.id', '=', 'a.bill_id')->leftJoin('staff as st', 'st.id', '=', 'a.approved_by')
            ->where('a.kind', 'diskon')->where('b.status', 'paid')->where('b.business_day', '>=', $from)->orderByDesc('a.id')
            ->get(['a.*', 'b.id as bill_id', DB::raw('b.table_amount + b.self_amount + b.other_amount AS base'), 'st.name as approved_name', 'b.business_day'])
            ->filter(fn (object $d): bool => (int) $d->base > 0 && $d->amount / $d->base * 100 >= (float) $s['kasir_discount_pct'])->values();

        return [
            'from' => $from, 'to' => $d0, 'discounts' => $discounts->all(),
            'voids' => DB::table('bills as b')->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
                ->where('b.status', 'void')->where('b.business_day', '>=', $from)->orderByDesc('b.id')->get(['b.id', 'b.total', 'b.void_reason', 'b.business_day', DB::raw("{$place} AS place")])->all(),
            'refunds' => DB::table('deposit_moves as d')->join('members as m', 'm.id', '=', 'd.member_id')->where('d.kind', 'refund')->where('d.business_day', '>=', $from)->orderByDesc('d.id')->get(['d.*', 'm.nickname'])->all(),
            'reduced' => DB::table('audit_log as a')->leftJoin('staff as st', 'st.id', '=', 'a.staff_id')->where('a.action', 'kurangi_item_terantar')->where('a.occurred_at', '>=', $rs)->orderByDesc('a.id')->get(['a.*', 'st.name as staff_name'])->all(),
            'cash_diff' => DB::table('day_closes')->where('day', '>=', $from)->where('closed', true)->whereColumn('cash_counted', '!=', 'cash_system')->orderByDesc('day')
                ->get(['day', DB::raw('cash_counted - cash_system AS diff'), 'note'])->all(),
            'shift_diff' => DB::table('shifts as sh')->join('staff as st', 'st.id', '=', 'sh.staff_id')->where('sh.closed_at', '>=', $rs)->whereColumn('sh.counted_cash', '!=', 'sh.expected_cash')->orderByDesc('sh.id')
                ->get(['sh.id', 'st.name', DB::raw('sh.counted_cash - sh.expected_cash AS diff'), 'sh.note', 'sh.closed_at'])->all(),
            'stock' => DB::table('products')->where('active', true)->whereNotNull('stock')->whereColumn('stock', '<=', 'low_stock')->orderBy('stock')->get(['name', 'stock', 'low_stock'])->all(),
            'dp' => DB::table('reservations')->where('dp_status', 'dibayar')->where('start_at', '<', now()->subHours(2))->orderBy('start_at')->get(['id', 'name', 'dp_amount', 'start_at'])->all(),
            'stale_bills' => DB::table('bills as b')->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
                ->where('b.status', 'open')->where('b.opened_at', '<', now()->subDay())->get(['b.id', 'b.total', DB::raw("{$place} AS place"), 'b.opened_at'])->all(),
            'rule' => ['pct' => $s['kasir_discount_pct']],
        ];
    }

    /**
     * @param  iterable<object>  $running
     */
    private function alarmCount(iterable $running, int $alarmMin): int
    {
        $n = 0;
        foreach ($running as $r) {
            if ($r->mode === 'terbuka') {
                continue;
            }
            $c = TablePricing::charge(['mode' => $r->mode, 'planned_min' => (int) $r->planned_min, 'pricing' => $r->pricing], CarbonImmutable::parse($r->started_at, 'UTC'), CarbonImmutable::now('UTC'));
            if (($c['remaining_min'] ?? PHP_INT_MAX) <= $alarmMin) {
                $n++;
            }
        }

        return $n;
    }

    /**
     * @param  list<string>  $statuses
     */
    private function lateCount(int $minutes, array $statuses): int
    {
        return DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')->whereIn('i.status', $statuses)->where('i.voided', false)
            ->where('b.status', 'open')->where('i.added_at', '<', now()->subMinutes($minutes))->count();
    }

    private function queueCount(string $day): int
    {
        return DB::table('queue_entries')->where('business_day', $day)->whereIn('status', ['menunggu', 'dipanggil'])->count();
    }

    /**
     * Langkah "siap buka": yang wajib sebelum malam pertama dan yang bisa menyusul.
     *
     * @param  array<string, int|float|string>  $s
     * @return list<array<string, mixed>>
     */
    private function checklist(array $s): array
    {
        $has = fn (string $q): bool => DB::selectOne("SELECT 1 AS x FROM {$q} LIMIT 1") !== null;

        $steps = [
            ['key' => 'tarif', 'label' => 'Tarif meja diisi', 'done' => $has('table_types WHERE rate_weekday > 0'), 'to' => '/pos/harga', 'must' => true],
            ['key' => 'kasir', 'label' => 'Akun kasir dibuat', 'done' => $has("staff WHERE role != 'owner' AND active = 1"), 'to' => '/pos/staf', 'must' => true],
            ['key' => 'stok', 'label' => 'Stok minuman dicatat', 'done' => $has('products WHERE stock > 0'), 'to' => '/pos/menu', 'must' => true],
            ['key' => 'qris', 'label' => 'Gambar QRIS dipasang', 'done' => (string) ($s['qris_image'] ?? '') !== '', 'to' => '/pos/pengaturan?tab=bayar', 'must' => true],
            ['key' => 'modal', 'label' => 'Modal awal dicatat', 'done' => $has("journals WHERE ref_type = 'modal'"), 'to' => '/pos/laporan?bagian=catat', 'must' => true],
            ['key' => 'venue', 'label' => 'Alamat dan WhatsApp venue', 'done' => (string) ($s['venue_address'] ?? '') !== '' && (string) ($s['venue_whatsapp'] ?? '') !== '', 'to' => '/pos/pengaturan?tab=profil', 'must' => false],
            ['key' => 'hadiah', 'label' => 'Hadiah tukar poin', 'done' => $has('rewards WHERE active = 1'), 'to' => '/pos/loyalty', 'must' => false],
            ['key' => 'paket', 'label' => 'Paket jam member', 'done' => $has('hour_packs WHERE active = 1'), 'to' => '/pos/harga', 'must' => false],
            ['key' => 'acara', 'label' => 'Acara pertama', 'done' => $has('events'), 'to' => '/pos/acara', 'must' => false],
            ['key' => 'member', 'label' => 'Member pertama', 'done' => $has('members'), 'to' => '/pos/member', 'must' => false],
            ['key' => 'nfc', 'label' => 'Gantungan NFC pertama', 'done' => $has('nfc_tags'), 'to' => '/pos/member', 'must' => false],
        ];

        // Langkah stok tidak bisa dikerjakan selama menu stok ditahan.
        return array_values(array_filter($steps, fn (array $x): bool => $x['key'] !== 'stok' || ! $this->settings->held('menu')));
    }
}
