<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `bills`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Bill extends Model
{
    public $timestamps = false;

    protected $table = 'bills';

    /** @var list<string> */
    protected $fillable = [
        'session_id',
        'member_id',
        'label',
        'status',
        'table_amount',
        'table_minutes',
        'table_mode',
        'table_type',
        'table_hh',
        'table_lines',
        'guest_name',
        'self_amount',
        'other_amount',
        'partner_amount',
        'discount',
        'tax',
        'total',
        'method',
        'cash_received',
        'opened_at',
        'paid_at',
        'business_day',
        'staff_id',
        'void_reason',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'table_hh' => 'boolean',
            'table_lines' => 'array',
            'opened_at' => 'datetime',
            'paid_at' => 'datetime',
            'business_day' => 'date:Y-m-d',
        ];
    }
}
