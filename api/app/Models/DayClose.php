<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `day_closes`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class DayClose extends Model
{
    public $timestamps = false;

    protected $table = 'day_closes';

    protected $primaryKey = 'day';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'day',
        'cash_system',
        'cash_counted',
        'qris_system',
        'qris_counted',
        'note',
        'closed',
        'staff_id',
        'occurred_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'day' => 'date:Y-m-d',
            'closed' => 'boolean',
            'occurred_at' => 'datetime',
        ];
    }
}
