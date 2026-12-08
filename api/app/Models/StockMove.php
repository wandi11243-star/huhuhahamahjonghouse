<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `stock_moves`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class StockMove extends Model
{
    public $timestamps = false;

    protected $table = 'stock_moves';

    /** @var list<string> */
    protected $fillable = [
        'product_id',
        'qty',
        'reason',
        'staff_id',
        'occurred_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'occurred_at' => 'datetime',
        ];
    }
}
