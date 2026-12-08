<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Carbon;

/**
 * Tabel `members`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 *
 * @property Carbon|null $locked_until
 * @property Carbon $created_at
 */
class Member extends Authenticatable
{
    public $timestamps = false;

    protected $table = 'members';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'nickname',
        'phone',
        'avatar',
        'member_code',
        'pin_hash',
        'agreed_at',
        'blocked',
        'failed',
        'locked_until',
        'created_at',
    ];

    /** @var list<string> */
    protected $hidden = ['pin_hash'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'agreed_at' => 'datetime',
            'blocked' => 'boolean',
            'locked_until' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    /** PIN disimpan di kolom pin_hash (bukan password). */
    public function getAuthPassword(): string
    {
        return $this->pin_hash;
    }

    public function getRememberTokenName(): string
    {
        return '';
    }
}
