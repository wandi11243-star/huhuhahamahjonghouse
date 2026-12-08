<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `bill_adjustments`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class BillAdjustment extends Model
{
    public $timestamps = false;

    protected $table = 'bill_adjustments';

    /** @var list<string> */
    protected $fillable = [
        'bill_id',
        'kind',
        'label',
        'amount',
        'reward_id',
        'voucher_id',
        'points',
        'member_id',
        'approved_by',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [

        ];
    }
}
