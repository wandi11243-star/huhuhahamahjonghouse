<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `loyalty_moves`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class LoyaltyMove extends Model
{
    public $timestamps = false;

    protected $table = 'loyalty_moves';

    /** @var list<string> */
    protected $fillable = [
        'member_id',
        'kind',
        'points',
        'bill_id',
        'note',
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
