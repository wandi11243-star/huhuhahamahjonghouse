<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `hour_packs`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class HourPack extends Model
{
    public $timestamps = false;

    protected $table = 'hour_packs';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'minutes',
        'price',
        'bonus_points',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'active' => 'boolean',
        ];
    }
}
