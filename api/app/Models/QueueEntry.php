<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `queue_entries`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class QueueEntry extends Model
{
    public $timestamps = false;

    protected $table = 'queue_entries';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'phone',
        'pax',
        'type_id',
        'note',
        'status',
        'table_id',
        'business_day',
        'created_at',
        'called_at',
        'done_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'business_day' => 'date:Y-m-d',
            'created_at' => 'datetime',
            'called_at' => 'datetime',
            'done_at' => 'datetime',
        ];
    }
}
