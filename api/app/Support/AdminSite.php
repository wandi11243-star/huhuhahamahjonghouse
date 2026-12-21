<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Kasir (halaman /pos dan API staf) hanya dibuka di subdomain admin, misalnya admin.huhuhahamahjonghouse.com.
 * Aktif bila ADMIN_URL diisi. Kosong = semua jalur tetap terbuka di satu domain (dipakai lokal dan tes).
 */
final class AdminSite
{
    public static function url(): ?string
    {
        $url = config('huhuhaha.admin_url');

        $url = is_string($url) ? rtrim(trim($url), '/') : '';

        return $url !== '' ? $url : null;
    }

    public static function host(): ?string
    {
        $url = self::url();
        $host = $url === null ? null : parse_url($url, PHP_URL_HOST);

        return is_string($host) && $host !== '' ? strtolower($host) : null;
    }

    /** Permintaan ke domain utama padahal kasir sudah dipindah ke subdomain admin. */
    public static function isMainSite(Request $request): bool
    {
        $host = self::host();

        return $host !== null && strtolower($request->getHost()) !== $host;
    }

    /** Jalur khusus kasir: halaman /pos dan API staf. */
    public static function isStaffPath(Request $request): bool
    {
        return $request->is('pos', 'pos/*', 'api/v1/pos', 'api/v1/pos/*', 'api/v1/staff', 'api/v1/staff/*');
    }
}
