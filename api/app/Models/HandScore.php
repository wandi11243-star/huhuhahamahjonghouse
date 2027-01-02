<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `hand_scores`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class HandScore extends Model
{
    public $timestamps = false;

    protected $table = 'hand_scores';

    protected $primaryKey = null; // kunci gabungan (hand_id, seat)

    public $incrementing = false;

    /** @var list<string> */
    protected $fillable = [
        'hand_id',
        'member_id',
        'played_by',
        'seat',
        'points',
        'won',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'won' => 'boolean',
        ];
    }
}
