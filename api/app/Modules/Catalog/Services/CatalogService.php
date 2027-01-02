<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Services;

use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Menu: produk, kategori, dan daftar kategori.
 */
class CatalogService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @return array{products: list<array<string, mixed>>, categories: list<array<string, mixed>>}
     */
    public function menu(): array
    {
        $cats = DB::table('menu_categories')->orderBy('sort')->orderBy('name')->get();
        $order = $cats->pluck('name')->flip();
        $rows = DB::table('products as p')->leftJoin('partners as pa', 'pa.id', '=', 'p.partner_id')->where('p.active', true)
            ->orderByRaw('p.partner_id IS NOT NULL')->orderBy('p.partner_id')->orderBy('p.category')->orderBy('p.sort')->orderBy('p.name')
            ->get(['p.*', 'pa.name as partner_name'])
            ->sort(fn (object $a, object $b): int => [$order[$a->category] ?? 99, $a->sort] <=> [$order[$b->category] ?? 99, $b->sort])
            ->map(fn (object $p): array => ['options' => json_decode((string) $p->options, true) ?: []] + (array) $p)
            ->values()->all();

        return ['products' => $rows, 'categories' => $cats->map(fn (object $c): array => (array) $c)->all()];
    }

    /**
     * @param  array<string, mixed>  $x
     */
    public function save(array $x): void
    {
        $partnerId = ! empty($x['partner_id']) ? (int) $x['partner_id'] : null;
        if ($partnerId !== null && ! DB::table('partners')->where('id', $partnerId)->exists()) {
            throw DomainFail::notFound('Tetangga tidak ditemukan.');
        }
        $category = trim((string) ($x['category'] ?? '')) ?: 'Lainnya';
        $station = $partnerId !== null ? 'tetangga' : (in_array($x['station'] ?? null, ['bar', 'dapur'], true) ? $x['station'] : 'bar');
        $row = [
            'name' => trim((string) $x['name']), 'category' => $category, 'price' => (int) $x['price'], 'cost' => (int) ($x['cost'] ?? 0),
            'partner_id' => $partnerId, 'low_stock' => (int) ($x['low_stock'] ?? 0), 'description' => mb_substr((string) ($x['description'] ?? ''), 0, 120),
            'station' => $station, 'options' => json_encode($this->cleanOptions($x['options'] ?? []), JSON_UNESCAPED_UNICODE),
            'icon' => (string) ($x['icon'] ?? ''), 'photo' => $x['photo'] ?? '', 'sold_out' => (bool) ($x['sold_out'] ?? false), 'sort' => (int) ($x['sort'] ?? 0),
        ];
        DB::transaction(function () use ($x, $row, $category, $partnerId): void {
            DB::table('menu_categories')->insertOrIgnore(['name' => $category, 'sort' => 99, 'active' => true]);
            if (! empty($x['id'])) {
                if (! DB::table('products')->where('id', $x['id'])->update($row + ['active' => ($x['active'] ?? true) !== false])) {
                    if (! DB::table('products')->where('id', $x['id'])->exists()) {
                        throw DomainFail::notFound('Produk tidak ditemukan.');
                    }
                }

                return;
            }
            DB::table('products')->insert($row + ['stock' => $partnerId !== null ? null : 0]);
        });
    }

    /**
     * @return list<array{name: string, required: int, multi: int, choices: list<array<string, mixed>>}>
     */
    private function cleanOptions(mixed $groups): array
    {
        $out = [];
        foreach (is_array($groups) ? $groups : [] as $g) {
            if (empty($g['name']) || empty($g['choices']) || ! is_array($g['choices'])) {
                continue;
            }
            $choices = [];
            foreach ($g['choices'] as $ch) {
                if (! empty($ch['name'])) {
                    $choices[] = ['name' => mb_substr((string) $ch['name'], 0, 30)] + (((int) ($ch['price'] ?? 0)) !== 0 ? ['price' => (int) $ch['price']] : []);
                }
            }
            $out[] = ['name' => mb_substr((string) $g['name'], 0, 30), 'required' => ! empty($g['required']) ? 1 : 0, 'multi' => ! empty($g['multi']) ? 1 : 0, 'choices' => $choices];
        }

        return $out;
    }

    public function setPrice(int $id, int $price): void
    {
        $p = DB::table('products')->where('id', $id)->where('active', true)->first(['name', 'price']) ?? throw DomainFail::notFound('Produk tidak ditemukan.');
        DB::table('products')->where('id', $id)->update(['price' => $price]);
        $this->audit->record('ubah_harga', "{$p->name}: Rp{$p->price} jadi Rp{$price}");
    }

    public function setSoldOut(int $id, bool $soldOut): void
    {
        if (DB::table('products')->where('id', $id)->update(['sold_out' => $soldOut]) === 0 && ! DB::table('products')->where('id', $id)->exists()) {
            throw DomainFail::notFound('Produk tidak ditemukan.');
        }
    }

    /**
     * @param  list<array{name: string, active?: bool|null}>  $list
     */
    public function saveCategories(array $list): void
    {
        DB::transaction(function () use ($list): void {
            foreach ($list as $i => $c) {
                DB::table('menu_categories')->upsert(
                    [['name' => trim($c['name']), 'sort' => $i, 'active' => ($c['active'] ?? true) !== false]],
                    ['name'], ['sort', 'active'],
                );
            }
        });
    }
}
