<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `deposit_moves`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class DepositMove extends Model
{
    public $timestamps = false;

    protected $table = 'deposit_moves';

    /** @var list<string> */
    protected $fillable = [
        'member_id',
        'kind',
        'amount',
        'method',
        'fee',
        'bill_id',
        'note',
        'business_day',
        'staff_id',
        'occurred_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'business_day' => 'date:Y-m-d',
            'occurred_at' => 'datetime',
        ];
    }
}
