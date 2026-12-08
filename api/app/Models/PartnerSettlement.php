<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `partner_settlements`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class PartnerSettlement extends Model
{
    public $timestamps = false;

    protected $table = 'partner_settlements';

    /** @var list<string> */
    protected $fillable = [
        'partner_id',
        'gross',
        'commission',
        'paid',
        'method',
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
