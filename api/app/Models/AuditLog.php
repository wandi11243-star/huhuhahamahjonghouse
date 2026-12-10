<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `audit_log`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class AuditLog extends Model
{
    public $timestamps = false;

    protected $table = 'audit_log';

    /** @var list<string> */
    protected $fillable = [
        'staff_id',
        'action',
        'detail',
        'occurred_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'occurred_at' => 'datetime',
        ];
    }
}
