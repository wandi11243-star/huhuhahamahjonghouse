<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `table_sessions`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class TableSession extends Model
{
    public $timestamps = false;

    protected $table = 'table_sessions';

    /** @var list<string> */
    protected $fillable = [
        'table_id',
        'label',
        'mode',
        'planned_min',
        'package_id',
        'pricing',
        'started_at',
        'ended_at',
        'started_by',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'pricing' => 'array',
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }
}
