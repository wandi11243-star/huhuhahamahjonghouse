<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `products`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Product extends Model
{
    public $timestamps = false;

    protected $table = 'products';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'category',
        'price',
        'cost',
        'partner_id',
        'stock',
        'low_stock',
        'description',
        'station',
        'options',
        'icon',
        'photo',
        'sold_out',
        'sort',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'options' => 'array',
            'sold_out' => 'boolean',
            'active' => 'boolean',
        ];
    }
}
