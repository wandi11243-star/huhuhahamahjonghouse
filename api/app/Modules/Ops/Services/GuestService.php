<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Exceptions\DomainFail;
use App\Modules\Game\Services\GameService;
use App\Modules\Pos\Services\OrderItems;
use App\Modules\Pos\Services\TablePricing;
use App\Modules\Venue\Services\SettingsService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Yang dilakukan tamu dari HP di meja: panggil staf atau minta tagihan, lihat menu, pesan, dan lihat perkiraan tagihan.
 */
class GuestService
{
    public function __construct(
        private readonly GameService $games,
        private readonly OrderItems $items,
        private readonly SettingsService $settings,
    ) {}

    public function call(string $code, string $kind, string $note): bool
    {
        $t = $this->games->tableByCode($code);
        if ($this->runningBill($t->id) === null) {
            throw DomainFail::conflict('Meja ini belum dibuka.');
        }

        return DB::transaction(function () use ($t, $kind, $note): bool {
            if (DB::table('table_calls')->where('table_id', $t->id)->where('kind', $kind)->whereNull('done_at')->lockForUpdate()->exists()) {
                return false;
            }
            DB::table('table_calls')->insert(['table_id' => $t->id, 'kind' => $kind, 'note' => mb_substr($note, 0, 80), 'occurred_at' => now()]);

            return true;
        });
    }

    public function done(int $callId, int $staffId): void
    {
        DB::table('table_calls')->where('id', $callId)->update(['done_at' => now(), 'done_by' => $staffId]);
    }

    /**
     * @return array<string, mixed>
     */
    public function menu(): array
    {
        $products = DB::table('products as p')->leftJoin('partners as pa', 'pa.id', '=', 'p.partner_id')->where('p.active', true)
            ->where(fn ($q) => $q->whereNull('pa.active')->orWhere('pa.active', true))
            ->get(['p.id', 'p.name', 'p.category', 'p.price', 'p.description', 'p.icon', 'p.photo', 'p.options', 'p.sold_out', 'p.partner_id', 'p.station', 'p.sort', 'pa.name as partner_name']);
        $cats = DB::table('menu_categories')->where('active', true)->orderBy('sort')->pluck('name')->all();
        $order = array_flip($cats);
        $sorted = $products->sortBy(fn (object $p): array => [$order[$p->category] ?? 99, $p->sort])->values();

        return [
            'categories' => array_values(array_filter($cats, fn (string $n): bool => $sorted->contains('category', $n))),
            'products' => $sorted->map(fn (object $p): array => ['options' => json_decode((string) $p->options, true) ?: []] + (array) $p)->all(),
            'guest_order' => $this->settings->guestCanOrder(),
            'orders_held' => $this->settings->held('pesanan'),
        ];
    }

    /**
     * Pesanan tamu masuk berstatus menunggu sampai staf menerimanya.
     *
     * @param  list<array{product_id: int, qty?: int|null, note?: string|null, options?: array<string, mixed>|null}>  $items
     */
    public function order(string $code, array $items, string $name): void
    {
        if (! $this->settings->guestCanOrder()) {
            throw DomainFail::forbidden('Pesan dari HP sedang dimatikan. Panggil staf untuk memesan.');
        }
        $t = $this->games->tableByCode($code);
        $bill = $this->runningBill($t->id) ?? throw DomainFail::conflict('Meja ini belum dibuka. Minta kasir membuka meja dulu.');
        if (DB::table('bill_items')->where('bill_id', $bill->id)->where('status', 'menunggu')->count() > 30) {
            throw new DomainFail('Masih banyak pesanan menunggu konfirmasi staf.', 429, 'terlalu_banyak');
        }
        DB::transaction(function () use ($items, $bill, $name): void {
            foreach ($items as $it) {
                $this->items->add((int) $bill->id, (int) $it['product_id'], max(1, min(10, (int) ($it['qty'] ?? 1))), [
                    'note' => implode(': ', array_filter([$name, $it['note'] ?? ''], fn (?string $v): bool => $v !== null && $v !== '')),
                    'options' => $it['options'] ?? [], 'source' => 'tamu',
                ]);
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function bill(string $code): array
    {
        $t = $this->games->tableByCode($code);
        $b = $this->runningBill($t->id);
        if ($b === null) {
            return ['running' => false];
        }
        $items = DB::table('bill_items')->where('bill_id', $b->id)->where('voided', false)->where('status', '!=', 'ditolak')->orderBy('id')->get(['name', 'qty', 'price', 'options', 'status', 'source']);
        $charge = TablePricing::charge(['mode' => $b->mode, 'planned_min' => (int) $b->planned_min, 'pricing' => $b->pricing], CarbonImmutable::parse($b->started_at, 'UTC'), CarbonImmutable::now('UTC'));
        $fnb = (int) $items->where('status', '!=', 'menunggu')->sum(fn (object $i): int => (int) $i->price * (int) $i->qty);
        $adj = (int) DB::table('bill_adjustments')->where('bill_id', $b->id)->sum('amount');

        return ['running' => true, 'started_at' => $b->started_at, 'mode' => $b->mode, 'table' => $charge, 'items' => $items->all(),
            'fnb' => $fnb, 'discount' => $adj, 'estimate' => max(0, (int) $charge['amount'] + $fnb - $adj), 'at' => now()->toIso8601String()];
    }

    private function runningBill(int $tableId): ?object
    {
        return DB::table('table_sessions as ts')->join('bills as b', 'b.session_id', '=', 'ts.id')->where('ts.table_id', $tableId)->whereNull('ts.ended_at')
            ->first(['b.*', 'ts.started_at', 'ts.mode', 'ts.planned_min', 'ts.pricing']);
    }
}
