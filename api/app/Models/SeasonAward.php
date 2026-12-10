<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `season_awards`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class SeasonAward extends Model
{
    public $timestamps = false;

    protected $table = 'season_awards';

    protected $primaryKey = null; // kunci gabungan (season, place)

    public $incrementing = false;

    /** @var list<string> */
    protected $fillable = [
        'season',
        'place',
        'member_id',
        'points',
        'rounds',
        'prize',
        'awarded_at',
        'staff_id',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'awarded_at' => 'datetime',
        ];
    }
}
