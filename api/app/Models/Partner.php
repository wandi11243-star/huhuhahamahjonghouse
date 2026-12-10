<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `partners`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Partner extends Model
{
    public $timestamps = false;

    protected $table = 'partners';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'phone',
        'commission_pct',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'commission_pct' => 'decimal:2',
            'active' => 'boolean',
        ];
    }
}
