<?php

declare(strict_types=1);

namespace App\Auth;

use Illuminate\Support\Facades\Hash;

/**
 * Hash PIN 6 angka. Hanya ada 1 juta kemungkinan PIN, jadi hash saja tidak cukup bila database bocor:
 * PIN lebih dulu di-HMAC dengan APP_KEY (pepper) sebelum di-hash. Akibatnya database saja tidak bisa
 * ditebak di luar server. Konsekuensinya APP_KEY tidak boleh diganti setelah ada akun (PIN lama tidak akan cocok).
 */
class PinHasher
{
    private static ?string $dummyHash = null;

    public function make(string $pin): string
    {
        return Hash::make($this->pepper($pin));
    }

    public function check(string $pin, string $hash): bool
    {
        return Hash::check($this->pepper($pin), $hash);
    }

    /**
     * Pemeriksaan semu supaya login dengan akun yang tidak ada memakan waktu sama dengan akun yang ada.
     */
    public function burn(string $pin): void
    {
        self::$dummyHash ??= $this->make('000000');
        $this->check($pin, self::$dummyHash);
    }

    public static function isValid(?string $pin): bool
    {
        return (bool) preg_match('/^\d{6}$/', (string) $pin);
    }

    private function pepper(string $pin): string
    {
        return hash_hmac('sha256', $pin, (string) config('app.key'));
    }
}
