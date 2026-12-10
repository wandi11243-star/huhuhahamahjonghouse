<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `event_players`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class EventPlayer extends Model
{
    public $timestamps = false;

    protected $table = 'event_players';

    protected $primaryKey = null; // kunci gabungan (event_id, member_id)

    public $incrementing = false;

    /** @var list<string> */
    protected $fillable = [
        'event_id',
        'member_id',
        'status',
        'created_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }
}
