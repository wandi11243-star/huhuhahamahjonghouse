<?php

declare(strict_types=1);

namespace App\Auth;

use App\Models\Member;
use App\Models\Staff;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Masuk dan keluar untuk dua guard (staff dan member) pada satu session.
 *
 * Selain session Laravel, sesi dibatasi umurnya secara mutlak (staf 16 jam, member 90 hari sejak masuk)
 * dan diikat ke sidik jari PIN dan password: menggantinya atau menonaktifkan akun langsung mengakhiri semua sesinya.
 */
class AuthSessions
{
    public const KINDS = ['staff', 'member'];

    /** Umur sesi dalam jam. */
    private const LIFETIME_HOURS = ['staff' => 16, 'member' => 90 * 24];

    public function login(Request $request, string $kind, Staff|Member $account): void
    {
        Auth::guard($kind)->login($account);
        $request->session()->regenerate();
        $request->session()->put("{$kind}_login_at", now()->getTimestamp());
        $request->session()->put("{$kind}_fp", $this->fingerprint($account));
    }

    public function logout(Request $request, string $kind): void
    {
        Auth::guard($kind)->logout();
        $request->session()->forget(["{$kind}_login_at", "{$kind}_fp"]);

        $stillIn = collect(self::KINDS)->contains(fn (string $other): bool => $other !== $kind && Auth::guard($other)->check());
        $stillIn ? $request->session()->regenerate() : $request->session()->invalidate();
    }

    /**
     * Akun yang sedang masuk, atau null bila belum masuk, sesinya kedaluwarsa, atau PIN-nya sudah berganti.
     */
    public function current(Request $request, string $kind): Staff|Member|null
    {
        $account = Auth::guard($kind)->user();
        if (! $account instanceof Staff && ! $account instanceof Member) {
            return null;
        }

        $session = $request->session();
        $loginAt = (int) $session->get("{$kind}_login_at", 0);
        $expired = $loginAt === 0 || now()->getTimestamp() - $loginAt > self::LIFETIME_HOURS[$kind] * 3600;
        $changed = ! hash_equals((string) $session->get("{$kind}_fp", ''), $this->fingerprint($account));

        if ($expired || $changed) {
            $this->logout($request, $kind);

            return null;
        }

        return $account;
    }

    private function fingerprint(Staff|Member $account): string
    {
        $password = $account instanceof Staff ? (string) $account->password_hash : '';

        return hash('sha256', $account->pin_hash.$password);
    }
}
