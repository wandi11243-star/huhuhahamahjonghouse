<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `game_log`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class GameLog extends Model
{
    public $timestamps = false;

    protected $table = 'game_log';

    /** @var list<string> */
    protected $fillable = [
        'game_id',
        'message',
        'member_id',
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
