<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `discount_presets`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class DiscountPreset extends Model
{
    public $timestamps = false;

    protected $table = 'discount_presets';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'pct',
        'stackable',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'pct' => 'decimal:2',
            'stackable' => 'boolean',
            'active' => 'boolean',
        ];
    }
}
