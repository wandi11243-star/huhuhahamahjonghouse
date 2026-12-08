<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `checks`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Check extends Model
{
    public $timestamps = false;

    protected $table = 'checks';

    /** @var list<string> */
    protected $fillable = [
        'kind',
        'member_id',
        'ref_id',
        'detail',
        'status',
        'created_at',
        'decided_by',
        'decided_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
            'decided_at' => 'datetime',
        ];
    }
}
