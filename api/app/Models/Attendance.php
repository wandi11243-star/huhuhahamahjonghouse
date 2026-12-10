<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `attendance`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Attendance extends Model
{
    public $timestamps = false;

    protected $table = 'attendance';

    /** @var list<string> */
    protected $fillable = [
        'staff_id',
        'business_day',
        'clock_in',
        'clock_out',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'business_day' => 'date:Y-m-d',
            'clock_in' => 'datetime',
            'clock_out' => 'datetime',
        ];
    }
}
