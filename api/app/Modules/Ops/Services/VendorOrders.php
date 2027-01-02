<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Modules\Venue\Services\SettingsService;
use App\Support\BusinessDay;
use App\Support\PageInput;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Pesanan titipan tetangga: penanda WA sudah dikirim, dan rekap harian per tetangga.
 */
class VendorOrders
{
    /** Urutan jalannya pesanan. Yang dihapus tetap tampil, tetapi tidak dihitung sebagai uang. */
    public const STATES = ['belum', 'dikirim', 'diproses', 'diantar', 'dihapus'];

    private const STATE = "CASE WHEN b.status = 'void' OR i.voided = 1 OR i.status = 'ditolak' THEN 'dihapus'
        WHEN i.status = 'diantar' THEN 'diantar' WHEN i.status IN ('proses', 'siap') THEN 'diproses'
        WHEN i.sent_at IS NOT NULL THEN 'dikirim' ELSE 'belum' END";

    public function __construct(private readonly SettingsService $settings) {}

    /**
     * @param  list<int>  $ids
     */
    public function markSent(array $ids, bool $sent, int $staffId): void
    {
        DB::table('bill_items')->whereIn('id', $ids)->whereNotNull('partner_id')->where('voided', false)
            ->whereIn('status', $sent ? ['baru', 'proses', 'siap'] : ['baru'])
            ->update(['sent_at' => $sent ? now() : null, 'sent_by' => $sent ? $staffId : null]);
    }

    /**
     * @return array{day: string, partners: list<array<string, mixed>>}
     */
    public function recap(string $day): array
    {
        $items = $this->items($day)->groupBy('i.partner_id', 'i.name', 'i.options', 'i.price', 'i.commission_pct', 'state')
            ->orderBy('i.name')->orderBy('i.options')
            ->selectRaw('i.partner_id, i.name, i.options, i.price, i.commission_pct, '.self::STATE." AS state, COUNT(*) AS n, SUM(i.qty) AS qty,
                SUM(CASE WHEN b.status = 'open' THEN i.qty * i.price ELSE 0 END) AS unpaid")->get()->groupBy('partner_id');

        $partners = DB::table('partners')->where(fn (Builder $q) => $q->where('active', true)->orWhereIn('id', $items->keys()))->orderBy('id')->get()
            ->map(function (object $p) use ($items): array {
                $rows = $items->get($p->id) ?? collect();
                $live = $rows->where('state', '!=', 'dihapus');
                $gross = (int) $live->sum(fn (object $r): int => (int) $r->qty * (int) $r->price);
                $commission = (int) round($live->sum(fn (object $r): float => (int) $r->qty * (int) $r->price * (float) $r->commission_pct / 100));

                return [
                    'id' => (int) $p->id, 'name' => $p->name, 'phone' => $p->phone, 'commission_pct' => (float) $p->commission_pct,
                    'counts' => array_combine(self::STATES, array_map(fn (string $s): int => (int) $rows->where('state', $s)->sum('n'), self::STATES)),
                    'items' => $live->groupBy(fn (object $r): string => "{$r->name}|{$r->options}|{$r->price}")->map(fn ($g): array => [
                        'name' => $g[0]->name, 'options' => $g[0]->options, 'price' => (int) $g[0]->price, 'qty' => (int) $g->sum('qty'), 'total' => (int) $g->sum('qty') * (int) $g[0]->price,
                    ])->values()->all(),
                    'gross' => $gross, 'commission' => $commission, 'payable' => $gross - $commission, 'unpaid' => (int) $live->sum('unpaid'),
                ];
            })->all();

        return ['day' => $day, 'partners' => array_values($partners)];
    }

    /**
     * @return array{rows: list<array<string, mixed>>, meta: array<string, int>}
     */
    public function orders(string $day, ?int $partnerId, ?string $state, PageInput $page): array
    {
        $q = $this->items($day)->join('partners as p', 'p.id', '=', 'i.partner_id')
            ->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
            ->leftJoin('staff as vs', 'vs.id', '=', 'i.voided_by')->leftJoin('staff as ss', 'ss.id', '=', 'i.sent_by')
            ->when($partnerId !== null, fn (Builder $x) => $x->where('i.partner_id', $partnerId))
            ->when($state !== null, fn (Builder $x) => $x->whereRaw(self::STATE.' = ?', [$state]))
            ->orderByDesc('i.added_at')->orderByDesc('i.id');
        $state = DB::raw(self::STATE.' AS state');
        $reason = DB::raw("CASE WHEN i.voided = 1 THEN i.void_reason WHEN i.status = 'ditolak' THEN i.note WHEN b.status = 'void' THEN b.void_reason ELSE '' END AS reason");
        ['rows' => $rows, 'meta' => $meta] = $page->get($q, ['i.id', 'i.bill_id', 'i.name', 'i.options', 'i.note', 'i.qty', 'i.price', 'i.partner_id', 'i.added_at', 'i.sent_at',
            'i.served_at', 'b.status as bill_status', 'b.order_no', 'p.name as partner_name', DB::raw('COALESCE(t.name, b.label) AS place'), $state, $reason,
            'vs.name as voided_by', 'ss.name as sent_by']);

        return ['rows' => $rows->map(fn (object $r): array => (array) $r)->all(), 'meta' => $meta];
    }

    /** Item titipan satu hari usaha. Yang dikurangi sebelum dikirim tanpa alasan, dan yang belum diterima staf, tidak ikut. */
    private function items(string $day): Builder
    {
        [$from, $to] = BusinessDay::range($day, (int) $this->settings->get('day_cutoff', 0));

        return DB::table('bill_items as i')->join('bills as b', 'b.id', '=', 'i.bill_id')->whereNotNull('i.partner_id')
            ->where('i.added_at', '>=', $from)->where('i.added_at', '<', $to)->where('i.status', '!=', 'menunggu')
            ->where(fn (Builder $q) => $q->where('i.voided', false)->orWhere('i.void_reason', '!=', ''));
    }
}
