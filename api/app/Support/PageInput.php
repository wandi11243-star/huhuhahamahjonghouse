<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Halaman daftar: ?page= dan ?per_page= (bawaan 20, paling banyak 100). Hasilnya dikirim sebagai meta di amplop API.
 */
final readonly class PageInput
{
    private function __construct(public int $page, public int $perPage) {}

    public static function from(Request $request): self
    {
        $v = validator($request->query(), [
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ], ['page.*' => 'Nomor halaman tidak valid.', 'per_page.*' => 'Paling banyak 100 baris per halaman.'])->validate();

        return new self((int) ($v['page'] ?? 1), (int) ($v['per_page'] ?? 20));
    }

    /**
     * @param  list<string|Expression>  $columns
     * @return array{rows: Collection<int, \stdClass>, meta: array{page: int, per_page: int, total: int, last_page: int}}
     */
    public function get(Builder $q, array $columns): array
    {
        $total = $q->getCountForPagination();

        return ['rows' => $q->forPage($this->page, $this->perPage)->get($columns), 'meta' => $this->meta($total)];
    }

    /**
     * @return array{page: int, per_page: int, total: int, last_page: int}
     */
    public function meta(int $total): array
    {
        return ['page' => $this->page, 'per_page' => $this->perPage, 'total' => $total, 'last_page' => max(1, (int) ceil($total / $this->perPage))];
    }
}
