<?php

declare(strict_types=1);

namespace App\Auth;

use App\Exceptions\DomainFail;
use App\Models\Member;
use App\Models\Staff;
use Illuminate\Support\Facades\DB;

/**
 * Memeriksa PIN dengan penguncian akun: 5 PIN salah berturut-turut mengunci akun 15 menit.
 * Pemeriksaan dan pencatatan percobaan terjadi dalam satu transaksi dengan baris terkunci,
 * jadi tebakan paralel tidak bisa mengakali hitungan.
 */
class PinGate
{
    public const MAX_FAILED = 5;

    public const LOCK_MINUTES = 15;

    public function __construct(private readonly PinHasher $hasher) {}

    /**
     * @param  string  $wrongMessage  pesan bila PIN salah (berbeda per layar login)
     *
     * @throws DomainFail 401 bila PIN salah, 429 bila akun sedang terkunci
     */
    public function verify(Staff|Member $account, ?string $pin, string $wrongMessage): void
    {
        $this->attempt($account, $pin, 'pin_hash', $wrongMessage, 'PIN salah terlalu sering.');
    }

    /**
     * Password staf. Akun lama yang belum punya password masih memakai PIN-nya. Hitungan percobaan sama dengan PIN.
     *
     * @throws DomainFail
     */
    public function verifyPassword(Staff $account, string $password, string $wrongMessage): void
    {
        $column = $account->password_hash === null ? 'pin_hash' : 'password_hash';
        $this->attempt($account, $password, $column, $wrongMessage, 'Terlalu banyak percobaan salah.');
    }

    private function attempt(Staff|Member $account, ?string $secret, string $column, string $wrongMessage, string $lockedMessage): void
    {
        $result = DB::transaction(function () use ($account, $secret, $column): array {
            $row = $account::query()->lockForUpdate()->findOrFail($account->getKey());

            if ($row->locked_until !== null && $row->locked_until->isFuture()) {
                return ['locked', (int) ceil(max(0, $row->locked_until->getTimestamp() - time()) / 60)];
            }

            if ($this->hasher->check((string) $secret, (string) $row->getAttribute($column))) {
                if ($row->failed > 0 || $row->locked_until !== null) {
                    $row->forceFill(['failed' => 0, 'locked_until' => null])->save();
                }

                return ['ok', 0];
            }

            $failed = $row->failed + 1;
            $locks = $failed >= self::MAX_FAILED;
            $row->forceFill([
                'failed' => $locks ? 0 : $failed,
                'locked_until' => $locks ? now()->addMinutes(self::LOCK_MINUTES) : null,
            ])->save();

            return ['wrong', 0];
        });

        [$status, $minutes] = $result;

        if ($status === 'locked') {
            throw new DomainFail("{$lockedMessage} Coba lagi {$minutes} menit lagi.", 429, 'terkunci');
        }
        if ($status === 'wrong') {
            throw new DomainFail($wrongMessage, 401, 'pin_salah');
        }
    }
}
