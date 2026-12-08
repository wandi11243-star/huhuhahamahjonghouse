<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `table_types`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class TableType extends Model
{
    public $timestamps = false;

    protected $table = 'table_types';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'color',
        'rate_weekday',
        'rate_weekend',
        'rate_holiday',
        'sort',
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
