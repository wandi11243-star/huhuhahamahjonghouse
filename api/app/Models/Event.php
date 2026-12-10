<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `events`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Event extends Model
{
    public $timestamps = false;

    protected $table = 'events';

    /** @var list<string> */
    protected $fillable = [
        'kind',
        'name',
        'starts_at',
        'ruleset',
        'rounds',
        'hands_per_round',
        'max_players',
        'table_ids',
        'prize',
        'public_signup',
        'status',
        'note',
        'created_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'table_ids' => 'array',
            'public_signup' => 'boolean',
            'created_at' => 'datetime',
        ];
    }
}
