<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `packages`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Package extends Model
{
    public $timestamps = false;

    protected $table = 'packages';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'minutes',
        'price_weekday',
        'price_weekend',
        'price_holiday',
        'type_ids',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'type_ids' => 'array',
            'active' => 'boolean',
        ];
    }
}
