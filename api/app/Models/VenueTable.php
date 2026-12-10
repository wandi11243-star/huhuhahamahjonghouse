<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `venue_tables`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class VenueTable extends Model
{
    public $timestamps = false;

    protected $table = 'venue_tables';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'code',
        'type_id',
        'active',
        'needs_clean',
        'pos_x',
        'pos_y',
        'sort',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'active' => 'boolean',
            'needs_clean' => 'boolean',
        ];
    }
}
