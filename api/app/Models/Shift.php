<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `shifts`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Shift extends Model
{
    public $timestamps = false;

    protected $table = 'shifts';

    /** @var list<string> */
    protected $fillable = [
        'staff_id',
        'opened_at',
        'opening_cash',
        'closed_at',
        'expected_cash',
        'counted_cash',
        'closed_by',
        'note',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }
}
