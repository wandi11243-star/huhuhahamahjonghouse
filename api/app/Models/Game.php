<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `games`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Game extends Model
{
    public $timestamps = false;

    protected $table = 'games';

    /** @var list<string> */
    protected $fillable = [
        'table_id',
        'session_id',
        'event_id',
        'event_round',
        'ruleset',
        'status',
        'first_dealer',
        'started_at',
        'ended_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }
}
