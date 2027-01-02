<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Exceptions\DomainFail;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Menambah dan mengubah item tagihan: pilihan produk (es/panas, gula, tambahan), stok, dan penggabungan baris.
 */
class OrderItems
{
    /**
     * Pilihan produk divalidasi dan diberi harga di server.
     *
     * @param  array<int, array<string, mixed>>  $groups
     * @param  array<string, mixed>  $chosen
     * @return array{label: string, extra: int}
     */
    public function resolveOptions(string $productName, array $groups, array $chosen, bool $auto = false): array
    {
        $labels = [];
        $extra = 0;
        foreach ($groups as $g) {
            $prices = [];
            foreach ($g['choices'] as $choice) {
                $prices[$choice['name']] = (int) ($choice['price'] ?? 0);
            }
            $picked = array_values(array_filter(
                (array) ($chosen[$g['name']] ?? []),
                fn ($n): bool => is_string($n) && array_key_exists($n, $prices),
            ));
            if ($auto && ! empty($g['required']) && $picked === []) {
                $picked = [$g['choices'][0]['name']];
            }
            if (! empty($g['required']) && $picked === []) {
                throw new DomainFail('Pilih '.mb_strtolower($g['name'])." untuk {$productName}.", 422, 'validasi');
            }
            if (empty($g['multi']) && count($picked) > 1) {
                throw new DomainFail("{$g['name']} hanya boleh satu.", 422, 'validasi');
            }
            foreach ($picked as $n) {
                $extra += (int) ($prices[$n] ?? 0);
                $labels[] = $n;
            }
        }

        return ['label' => implode(', ', $labels), 'extra' => $extra];
    }

    /**
     * @param  array{note?: string|null, options?: array<string, mixed>|null, source?: string, status?: string|null, auto?: bool}  $opts
     * @return array{name: string, price: int}
     */
    public function add(int $billId, int $productId, int $qty, array $opts = []): array
    {
        return DB::transaction(function () use ($billId, $productId, $qty, $opts): array {
            $p = DB::table('products as p')->leftJoin('partners as pa', 'pa.id', '=', 'p.partner_id')
                ->where('p.id', $productId)->where('p.active', true)->lockForUpdate()
                ->first(['p.*', 'pa.commission_pct']);
            if ($p === null) {
                throw DomainFail::notFound('Produk tidak ditemukan.');
            }
            if ($p->sold_out) {
                throw DomainFail::conflict("{$p->name} sedang habis.");
            }

            $source = $opts['source'] ?? 'staf';
            $groups = json_decode((string) $p->options, true) ?: [];
            $opt = $this->resolveOptions($p->name, $groups, $opts['options'] ?? [], (bool) ($opts['auto'] ?? false));
            $price = (int) $p->price + $opt['extra'];
            $status = $opts['status'] ?? ($source === 'tamu' ? 'menunggu' : 'baru');
            $takesStock = $status !== 'menunggu' && $p->stock !== null;
            if ($takesStock && $p->stock < $qty) {
                throw DomainFail::conflict("Stok {$p->name} tinggal {$p->stock}.");
            }

            $note = mb_substr((string) ($opts['note'] ?? ''), 0, 80);
            $same = $note !== '' ? null : DB::table('bill_items')
                ->where(['bill_id' => $billId, 'product_id' => $p->id, 'voided' => false, 'status' => $status, 'note' => '', 'options' => $opt['label'], 'price' => $price, 'source' => $source])
                // Yang WA-nya sudah dikirim ke tetangga tidak ditambah diam-diam; tambahan jadi pesanan baru.
                ->whereNull('sent_at')
                ->lockForUpdate()->first(['id']);

            if ($same !== null) {
                DB::table('bill_items')->where('id', $same->id)->increment('qty', $qty);
            } else {
                DB::table('bill_items')->insert([
                    'bill_id' => $billId, 'product_id' => $p->id, 'name' => $p->name, 'category' => $p->category, 'price' => $price,
                    'cost' => $p->cost, 'qty' => $qty, 'partner_id' => $p->partner_id, 'commission_pct' => $p->commission_pct ?? 0,
                    'note' => $note, 'options' => $opt['label'], 'station' => $p->partner_id ? 'tetangga' : $p->station,
                    'source' => $source, 'status' => $status, 'added_at' => now(),
                ]);
            }
            if ($takesStock) {
                DB::table('products')->where('id', $p->id)->decrement('stock', $qty);
                $this->stockMove((int) $p->id, -$qty, 'jual');
            }

            return ['name' => $p->name, 'price' => $price];
        });
    }

    public function stockMove(int $productId, int $qty, string $reason): void
    {
        DB::table('stock_moves')->insert([
            'product_id' => $productId, 'qty' => $qty, 'reason' => $reason,
            'staff_id' => Auth::guard('staff')->id(), 'occurred_at' => now(),
        ]);
    }
}
