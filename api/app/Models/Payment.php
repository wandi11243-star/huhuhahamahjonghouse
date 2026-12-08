<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `payments`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Payment extends Model
{
    public $timestamps = false;

    protected $table = 'payments';

    /** @var list<string> */
    protected $fillable = [
        'bill_id',
        'method',
        'amount',
        'fee',
        'member_id',
        'cash_received',
        'minutes',
        'reservation_id',
        'shift_id',
        'business_day',
        'staff_id',
        'voided',
        'occurred_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'business_day' => 'date:Y-m-d',
            'voided' => 'boolean',
            'occurred_at' => 'datetime',
        ];
    }
}
