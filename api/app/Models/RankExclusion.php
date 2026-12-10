<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `rank_exclusions`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class RankExclusion extends Model
{
    public $timestamps = false;

    protected $table = 'rank_exclusions';

    protected $primaryKey = null; // kunci gabungan (member_id, season)

    public $incrementing = false;

    /** @var list<string> */
    protected $fillable = [
        'member_id',
        'season',
        'reason',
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
