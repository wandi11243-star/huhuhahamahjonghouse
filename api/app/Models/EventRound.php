<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `event_rounds`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class EventRound extends Model
{
    public $timestamps = false;

    protected $table = 'event_rounds';

    protected $primaryKey = null; // kunci gabungan (event_id, number)

    public $incrementing = false;

    /** @var list<string> */
    protected $fillable = [
        'event_id',
        'number',
        'status',
        'started_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
        ];
    }
}
