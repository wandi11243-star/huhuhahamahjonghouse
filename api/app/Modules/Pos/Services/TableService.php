<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Meja dan sesi sewa: daftar meja hidup, buka, perpanjang, pindah, hentikan timer, dan pengaturan meja.
 */
class TableService
{
    public function __construct(
        private readonly SettingsService $settings,
        private readonly PricingSnapshot $snapshots,
        private readonly BillCalculator $calculator,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * Denah kasir: semua meja aktif beserta sesi, tagihan, tarif berjalan, dan peringatan waktu.
     *
     * @return array<string, mixed>
     */
    public function board(Staff $staff): array
    {
        $now = CarbonImmutable::now('UTC');
        $s = $this->settings->all();
        $today = $this->settings->today();

        $rows = DB::table('venue_tables as t')->join('table_types as ty', 'ty.id', '=', 't.type_id')
            ->leftJoin('table_sessions as ts', fn ($j) => $j->on('ts.table_id', '=', 't.id')->whereNull('ts.ended_at'))
            ->leftJoin('bills as b', 'b.session_id', '=', 'ts.id')->leftJoin('members as m', 'm.id', '=', 'b.member_id')
            ->where('t.active', true)->orderBy('t.sort')->orderBy('t.id')
            ->get([
                't.id', 't.name', 't.code', 't.type_id', 't.pos_x', 't.pos_y', 'ty.name as type_name', 'ty.color as type_color',
                'ts.id as session_id', 'ts.started_at', 'ts.label', 'ts.mode', 'ts.planned_min', 'ts.pricing', 'ts.package_id', 'ts.started_by',
                'b.id as bill_id', 'b.self_amount', 'b.other_amount', 'b.partner_amount', 'b.guest_name', 'm.nickname as member',
            ]);

        $reservations = DB::table('reservations')->where('status', 'aktif')
            ->where('start_at', '>=', $now->subHours(3))->where('start_at', '<', $now->addHours(36))->orderBy('start_at')
            ->get(['id', 'table_id', 'name', 'start_at', 'duration_min', 'pax', 'dp_amount', 'dp_status']);
        $calls = DB::table('table_calls')->whereNull('done_at')->orderBy('occurred_at')->orderBy('id')->get(['id', 'table_id', 'kind', 'occurred_at']);
        $pending = DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')
            ->where('i.status', 'menunggu')->where('i.voided', false)->where('b.status', 'open')
            ->groupBy('b.session_id')->selectRaw('b.session_id, COUNT(*) as n')->pluck('n', 'session_id');
        $late = DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')
            ->whereIn('i.status', ['baru', 'proses', 'siap'])->where('i.voided', false)->where('b.status', 'open')
            ->where('i.added_at', '<', $now->subMinutes((int) $s['kitchen_late_min']))
            ->groupBy('b.session_id')->selectRaw('b.session_id, COUNT(*) as n')->pluck('n', 'session_id');
        $unpaid = DB::table('bills as b')->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
            ->where('b.status', 'open')->whereNotNull('ts.ended_at')
            ->orderBy('b.opened_at')->orderBy('b.id')->get(['b.id', 'b.label', 'b.total', 'b.session_id', 't.name as table_name']);

        $orders = DB::table('bills as b')->where('b.status', 'open')->whereNull('b.session_id')->orderBy('b.opened_at')->orderBy('b.id')
            ->get(['b.id', 'b.label', 'b.total', 'b.order_no', 'b.order_type', 'b.opened_at']);
        $open = DB::table('bill_items')->whereIn('bill_id', $orders->pluck('id'))->where('voided', false)->whereNotIn('status', ['ditolak'])->groupBy('bill_id')
            ->selectRaw("bill_id, SUM(qty) AS items, SUM(CASE WHEN status <> 'diantar' THEN qty ELSE 0 END) AS waiting,
                SUM(CASE WHEN status = 'baru' AND partner_id IS NOT NULL AND sent_at IS NULL THEN 1 ELSE 0 END) AS unsent")->get()->keyBy('bill_id');

        $games = $this->liveGames();

        $tables = [];
        foreach ($rows as $r) {
            $charge = null;
            $pricing = $r->pricing === null ? null : (json_decode((string) $r->pricing, true) ?: null);
            if ($r->session_id !== null) {
                $charge = TablePricing::charge(
                    ['mode' => $r->mode, 'planned_min' => (int) $r->planned_min, 'pricing' => $pricing],
                    CarbonImmutable::parse($r->started_at, 'UTC'),
                    $now,
                );
            }
            $timed = $charge !== null && $r->mode !== 'terbuka';
            $tables[] = [
                ...array_diff_key((array) $r, ['pricing' => 1]),
                'rate_now' => isset($pricing['rates']) ? $pricing['rates'][TablePricing::dayKind($now, $pricing)] : null,
                'charge' => $charge,
                'alarm' => $timed && ($charge['remaining_min'] ?? 0) <= (int) $s['alarm_min'],
                'over' => $timed && ($charge['remaining_min'] ?? 0) < 0,
                'game' => $games[$r->id] ?? null,
                'calls' => $calls->where('table_id', $r->id)->values()->map(fn (object $c): array => (array) $c)->all(),
                'pending' => (int) ($pending[$r->session_id] ?? 0),
                'late' => (int) ($late[$r->session_id] ?? 0),
                'reservation' => ($res = $reservations->first(
                    fn (object $x): bool => $x->table_id === $r->id && CarbonImmutable::parse($x->start_at, 'UTC')->addMinutes((int) $x->duration_min)->gt($now),
                )) === null ? null : (array) $res,
            ];
        }

        return [
            'now' => (int) $now->getPreciseTimestamp(3),
            'day_closed' => (bool) DB::table('day_closes')->where('day', $today)->value('closed'),
            'unpaid' => $unpaid->map(fn (object $r): array => (array) $r)->all(),
            'orders' => $orders->map(fn (object $r): array => (array) $r + [
                'items' => (int) ($open[$r->id]->items ?? 0), 'waiting' => (int) ($open[$r->id]->waiting ?? 0), 'unsent' => (int) ($open[$r->id]->unsent ?? 0),
            ])->all(),
            'types' => DB::table('table_types')->where('active', true)->orderBy('sort')->get()->map(fn (object $r): array => (array) $r)->all(),
            'queue' => DB::table('queue_entries')->whereIn('status', ['menunggu', 'dipanggil'])->where('business_day', $today)->count(),
            'shift' => ($shift = DB::table('shifts')->where('staff_id', $staff->id)->whereNull('closed_at')->first()) === null ? null : (array) $shift,
            'packages' => DB::table('packages')->where('active', true)->orderBy('id')->get()
                ->map(fn (object $p): array => [...(array) $p, 'type_ids' => json_decode((string) $p->type_ids, true) ?: []])->all(),
            'settings' => ['alarm_min' => $s['alarm_min'], 'min_rent_min' => $s['min_rent_min'], 'block' => $s['bill_block'], 'late_min' => $s['kitchen_late_min']],
            'calls' => $calls->map(fn (object $c): array => (array) $c)->all(),
            'tables' => $tables,
            'unassigned_reservations' => $reservations->filter(fn (object $x): bool => $x->table_id === null)->values()->map(fn (object $x): array => (array) $x)->all(),
        ];
    }

    /**
     * Game yang sedang jalan per meja, untuk kartu meja kasir: nama pemain yang duduk dan jumlah hand tercatat.
     *
     * @return array<int, array{id: int, players: string, seated: int, hands: int}>
     */
    private function liveGames(): array
    {
        $games = DB::table('games')->where('status', 'main')->whereNotNull('table_id')->get(['id', 'table_id']);
        if ($games->isEmpty()) {
            return [];
        }
        $ids = $games->pluck('id')->all();
        $seats = DB::table('game_seats as gs')->leftJoin('members as m', 'm.id', '=', 'gs.member_id')
            ->whereIn('gs.game_id', $ids)->whereNull('gs.left_at')->orderBy('gs.seat')
            ->get(['gs.game_id', 'm.nickname', 'gs.guest_name'])->groupBy('game_id');
        $hands = DB::table('hands')->whereIn('game_id', $ids)->where('status', '!=', 'batal')->whereIn('kind', ['menang', 'seri', 'manual'])
            ->groupBy('game_id')->selectRaw('game_id, COUNT(*) AS n')->pluck('n', 'game_id');

        $out = [];
        foreach ($games as $g) {
            $names = collect($seats->get($g->id, []))->map(fn (object $s): string => (string) ($s->nickname ?? $s->guest_name ?? ''))->filter()->values();
            $out[(int) $g->table_id] = [
                'id' => (int) $g->id,
                'players' => $names->implode(', '),
                'seated' => count($seats->get($g->id, [])),
                'hands' => (int) ($hands[$g->id] ?? 0),
            ];
        }

        return $out;
    }

    /**
     * Buka meja dan tagihannya. Tanpa staf berarti pemain memulai sendiri lewat QR meja.
     *
     * @param  array{label?: string|null, member_id?: int|null, reservation_id?: int|null, mode?: string|null, minutes?: int|null, package_id?: int|null, guest_name?: string|null}  $in
     * @return int id tagihan
     */
    public function start(int $tableId, array $in, ?Staff $staff): int
    {
        return DB::transaction(function () use ($tableId, $in, $staff): int {
            $table = DB::table('venue_tables')->where('id', $tableId)->where('active', true)->lockForUpdate()->first();
            if ($table === null) {
                throw DomainFail::notFound('Meja tidak ditemukan.');
            }
            if (DB::table('table_sessions')->where('table_id', $tableId)->whereNull('ended_at')->exists()) {
                throw DomainFail::conflict("{$table->name} sedang dipakai.");
            }
            $mode = in_array($in['mode'] ?? '', ['terbuka', 'jam', 'paket'], true) ? $in['mode'] : 'terbuka';
            $pricing = $this->snapshots->build($tableId, $mode === 'paket' ? (int) ($in['package_id'] ?? 0) : null);
            if ($mode === 'paket' && $pricing['package'] === null) {
                throw new DomainFail('Pilih paket.', 422, 'validasi');
            }
            $planned = 0;
            if ($mode === 'jam') {
                $planned = (int) ($in['minutes'] ?? 0);
                if ($planned < 60) {
                    throw new DomainFail('Lama main minimal 1 jam.', 422, 'validasi');
                }
            }
            if ($mode === 'paket') {
                $planned = max(60, $pricing['package']['minutes']);
            }

            $at = now();
            $label = (string) ($in['label'] ?? '');
            $sessionId = DB::table('table_sessions')->insertGetId([
                'table_id' => $tableId, 'label' => $label, 'mode' => $mode, 'planned_min' => $planned,
                'package_id' => $mode === 'paket' ? $pricing['package']['id'] : null,
                'pricing' => json_encode($pricing), 'started_at' => $at, 'started_by' => $staff?->id,
            ]);
            $billId = DB::table('bills')->insertGetId([
                'session_id' => $sessionId, 'member_id' => $in['member_id'] ?? null, 'label' => $label,
                'guest_name' => mb_substr((string) ($in['guest_name'] ?? ''), 0, 40), 'opened_at' => $at, 'staff_id' => $staff?->id,
            ]);
            if (! empty($in['reservation_id'])) {
                // Meja di reservasi ikut meja yang benar-benar dipakai. Tautan ke tagihan membuat DP-nya bisa dipakai saat bayar.
                $came = DB::table('reservations')->where('id', $in['reservation_id'])->where('status', 'aktif')
                    ->update(['status' => 'datang', 'table_id' => $tableId]);
                if ($came > 0) {
                    DB::table('bills')->where('id', $billId)->update(['reservation_id' => $in['reservation_id']]);
                }
            }
            $this->calculator->recalc($billId);

            return $billId;
        });
    }

    public function extend(int $sessionId, int $minutes): void
    {
        $session = DB::table('table_sessions')->where('id', $sessionId)->whereNull('ended_at')->first();
        if ($session === null) {
            throw DomainFail::conflict('Meja tidak sedang jalan.');
        }
        if ($session->mode === 'terbuka') {
            throw DomainFail::conflict('Meja jam terbuka tidak perlu diperpanjang.');
        }
        DB::table('table_sessions')->where('id', $sessionId)->increment('planned_min', $minutes);
    }

    public function move(int $from, int $to): void
    {
        DB::transaction(function () use ($from, $to): void {
            $session = DB::table('table_sessions')->where('table_id', $from)->whereNull('ended_at')->lockForUpdate()->first();
            if ($session === null) {
                throw DomainFail::conflict('Meja asal tidak sedang jalan.');
            }
            if (! DB::table('venue_tables')->where('id', $to)->where('active', true)->exists()) {
                throw DomainFail::notFound('Meja tujuan tidak ditemukan.');
            }
            if (DB::table('table_sessions')->where('table_id', $to)->whereNull('ended_at')->exists()) {
                throw DomainFail::conflict('Meja tujuan sedang dipakai.');
            }
            DB::table('table_sessions')->where('id', $session->id)->update(['table_id' => $to]);
            DB::table('games')->where('table_id', $from)->where('status', 'main')->update(['table_id' => $to]);
            $this->audit->record('pindah_meja', "{$from} ke {$to}");
        });
    }

    /**
     * Hentikan timer meja: sewa dihitung final dan masuk tagihan.
     *
     * @return int id tagihan
     */
    public function stop(int $sessionId): int
    {
        return DB::transaction(function () use ($sessionId): int {
            $ts = DB::table('table_sessions')->where('id', $sessionId)->lockForUpdate()->first();
            if ($ts === null) {
                throw DomainFail::notFound('Sesi tidak ditemukan.');
            }
            if ($ts->ended_at !== null) {
                throw DomainFail::conflict('Timer meja ini sudah berhenti.');
            }
            $end = CarbonImmutable::now('UTC');
            $pricing = json_decode((string) $ts->pricing, true) ?: [];
            $charge = TablePricing::charge(
                ['mode' => $ts->mode, 'planned_min' => (int) $ts->planned_min, 'pricing' => $pricing],
                CarbonImmutable::parse($ts->started_at, 'UTC'),
                $end,
            );
            DB::table('table_sessions')->where('id', $sessionId)->update(['ended_at' => $end]);
            DB::table('bills')->where('session_id', $sessionId)->update([
                'table_amount' => $charge['amount'], 'table_minutes' => $charge['minutes'], 'table_mode' => $ts->mode,
                'table_type' => $pricing['type_name'] ?? null, 'table_hh' => ($charge['hh_amount'] ?? 0) > 0,
                'table_lines' => json_encode($charge['lines']),
            ]);
            $billId = (int) DB::table('bills')->where('session_id', $sessionId)->value('id');
            $this->calculator->recalc($billId);

            return $billId;
        });
    }

    /**
     * @return array{tables: list<array<string, mixed>>, types: list<array<string, mixed>>}
     */
    public function adminList(): array
    {
        return [
            'tables' => DB::table('venue_tables')->orderByDesc('active')->orderBy('sort')->orderBy('id')->get()->map(fn (object $r): array => (array) $r)->all(),
            'types' => DB::table('table_types')->orderBy('sort')->orderBy('id')->get()->map(fn (object $r): array => (array) $r)->all(),
        ];
    }

    /**
     * Tambah atau ubah meja (pemilik).
     *
     * @param  array{id?: int|null, name: string, type_id: int, active?: bool|null, sort?: int|null, pos_x?: int|null, pos_y?: int|null}  $in
     */
    public function adminSave(array $in): void
    {
        $name = trim($in['name']);
        if (! empty($in['id'])) {
            if (($in['active'] ?? true) === false && DB::table('table_sessions')->where('table_id', $in['id'])->whereNull('ended_at')->exists()) {
                throw DomainFail::conflict('Meja sedang dipakai.');
            }
            DB::table('venue_tables')->where('id', $in['id'])->update([
                'name' => $name, 'type_id' => $in['type_id'], 'active' => ($in['active'] ?? true) !== false,
                'sort' => (int) ($in['sort'] ?? 0), 'pos_x' => (int) ($in['pos_x'] ?? 0), 'pos_y' => (int) ($in['pos_y'] ?? 0),
            ]);
        } else {
            DB::table('venue_tables')->insert([
                'name' => $name, 'code' => 'm'.Str::lower(Str::random(7)), 'type_id' => $in['type_id'],
                'sort' => (int) DB::table('venue_tables')->max('sort') + 1, 'pos_x' => (int) ($in['pos_x'] ?? 0), 'pos_y' => (int) ($in['pos_y'] ?? 0),
            ]);
        }
        $this->audit->record('ubah_meja', $name);
    }
}
