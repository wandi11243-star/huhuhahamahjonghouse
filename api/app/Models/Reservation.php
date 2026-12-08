<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `reservations`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Reservation extends Model
{
    public $timestamps = false;

    protected $table = 'reservations';

    /** @var list<string> */
    protected $fillable = [
        'table_id',
        'member_id',
        'name',
        'phone',
        'start_at',
        'duration_min',
        'pax',
        'note',
        'status',
        'dp_amount',
        'dp_method',
        'dp_day',
        'dp_status',
        'staff_id',
        'created_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'dp_day' => 'date:Y-m-d',
            'created_at' => 'datetime',
        ];
    }
}
