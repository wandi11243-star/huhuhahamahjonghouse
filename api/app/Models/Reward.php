<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `rewards`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Reward extends Model
{
    public $timestamps = false;

    protected $table = 'rewards';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'points',
        'kind',
        'value',
        'product_id',
        'minutes',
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
