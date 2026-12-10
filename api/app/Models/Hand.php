<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `hands`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Hand extends Model
{
    public $timestamps = false;

    protected $table = 'hands';

    /** @var list<string> */
    protected $fillable = [
        'game_id',
        'number',
        'kind',
        'round_wind',
        'dealer',
        'winner',
        'from_seat',
        'faan',
        'detail',
        'scores',
        'status',
        'recorded_by_member',
        'recorded_by_staff',
        'occurred_at',
        'edited_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'detail' => 'array',
            'scores' => 'array',
            'occurred_at' => 'datetime',
            'edited_at' => 'datetime',
        ];
    }
}
