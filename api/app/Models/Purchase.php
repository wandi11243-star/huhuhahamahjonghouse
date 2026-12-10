<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `purchases`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Purchase extends Model
{
    public $timestamps = false;

    protected $table = 'purchases';

    /** @var list<string> */
    protected $fillable = [
        'product_id',
        'qty',
        'unit_cost',
        'total',
        'method',
        'supplier',
        'business_day',
        'staff_id',
        'occurred_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'business_day' => 'date:Y-m-d',
            'occurred_at' => 'datetime',
        ];
    }
}
