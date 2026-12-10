<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `table_calls`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class TableCall extends Model
{
    public $timestamps = false;

    protected $table = 'table_calls';

    /** @var list<string> */
    protected $fillable = [
        'table_id',
        'kind',
        'note',
        'occurred_at',
        'done_at',
        'done_by',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'occurred_at' => 'datetime',
            'done_at' => 'datetime',
        ];
    }
}
