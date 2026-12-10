<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `game_seats`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class GameSeat extends Model
{
    public $timestamps = false;

    protected $table = 'game_seats';

    /** @var list<string> */
    protected $fillable = [
        'game_id',
        'seat',
        'member_id',
        'guest_name',
        'joined_at',
        'left_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'joined_at' => 'datetime',
            'left_at' => 'datetime',
        ];
    }
}
