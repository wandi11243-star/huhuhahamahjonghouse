<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `hour_moves`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class HourMove extends Model
{
    public $timestamps = false;

    protected $table = 'hour_moves';

    /** @var list<string> */
    protected $fillable = [
        'member_id',
        'kind',
        'minutes',
        'value',
        'pack_id',
        'bill_id',
        'note',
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
