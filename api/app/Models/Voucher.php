<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `vouchers`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Voucher extends Model
{
    public $timestamps = false;

    protected $table = 'vouchers';

    /** @var list<string> */
    protected $fillable = [
        'code',
        'member_id',
        'name',
        'kind',
        'value',
        'product_id',
        'minutes',
        'source',
        'points',
        'status',
        'expires_at',
        'bill_id',
        'staff_id',
        'created_at',
        'used_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'created_at' => 'datetime',
            'used_at' => 'datetime',
        ];
    }
}
