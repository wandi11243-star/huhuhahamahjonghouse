<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `bill_items`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class BillItem extends Model
{
    public $timestamps = false;

    protected $table = 'bill_items';

    /** @var list<string> */
    protected $fillable = [
        'bill_id',
        'product_id',
        'name',
        'category',
        'price',
        'cost',
        'qty',
        'partner_id',
        'commission_pct',
        'note',
        'options',
        'station',
        'source',
        'status',
        'voided',
        'settlement_id',
        'added_at',
        'ready_at',
        'served_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'commission_pct' => 'decimal:2',
            'voided' => 'boolean',
            'added_at' => 'datetime',
            'ready_at' => 'datetime',
            'served_at' => 'datetime',
        ];
    }
}
