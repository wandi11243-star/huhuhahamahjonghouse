<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `journals`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Journal extends Model
{
    public $timestamps = false;

    protected $table = 'journals';

    /** @var list<string> */
    protected $fillable = [
        'business_day',
        'ref_type',
        'ref_id',
        'memo',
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
