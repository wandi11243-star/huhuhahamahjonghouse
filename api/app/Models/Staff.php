<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Carbon;

/**
 * Tabel `staff`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 *
 * @property int|null $role_id
 * @property string|null $username
 * @property string|null $password_hash
 * @property Carbon|null $locked_until
 * @property Carbon $created_at
 */
class Staff extends Authenticatable
{
    public const USERNAME_PATTERN = '/^[a-z0-9][a-z0-9._-]{2,29}$/';

    public const PASSWORD_MIN = 8;

    public $timestamps = false;

    protected $table = 'staff';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'username',
        'role',
        'role_id',
        'phone',
        'supervisor',
        'pin_hash',
        'password_hash',
        'active',
        'failed',
        'locked_until',
        'created_at',
    ];

    /** @var list<string> */
    protected $hidden = ['pin_hash', 'password_hash'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'supervisor' => 'boolean',
            'active' => 'boolean',
            'locked_until' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    /** Akun lama yang belum punya password masih memakai PIN. */
    public function getAuthPassword(): string
    {
        return $this->password_hash ?? $this->pin_hash;
    }

    public function getRememberTokenName(): string
    {
        return '';
    }
}
