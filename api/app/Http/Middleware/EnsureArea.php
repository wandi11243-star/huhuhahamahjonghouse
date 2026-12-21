<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Auth\Access;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Izin menu untuk peran buatan pemilik: membaca perlu "lihat", mengubah perlu "kelola".
 * Dipasang setelah AuthenticateStaff, misalnya ->middleware('area:meja').
 */
class EnsureArea
{
    public function handle(Request $request, Closure $next, string ...$areas): Response
    {
        $staff = $request->user('staff');
        if (! $staff instanceof Staff || ! self::allows($staff, $request, $areas)) {
            throw DomainFail::forbidden(self::message($request, $areas, $staff instanceof Staff ? $staff : null));
        }

        return $next($request);
    }

    /**
     * @param  list<string>  $areas
     */
    public static function allows(Staff $staff, Request $request, array $areas): bool
    {
        $need = $request->isMethodSafe() ? Access::VIEW : Access::MANAGE;
        foreach ($areas as $area) {
            if (Access::level($staff, $area) >= $need) {
                return true;
            }
        }

        return false;
    }

    /**
     * Pesan tolak. Mengubah tapi peran bisa melihat salah satu menu: sebut menu itu.
     *
     * @param  list<string>  $areas
     */
    public static function message(Request $request, array $areas, ?Staff $staff = null): string
    {
        if (! $request->isMethodSafe() && $staff !== null) {
            foreach ($areas as $area) {
                if (Access::level($staff, $area) >= Access::VIEW) {
                    $name = Access::AREAS[$area] ?? 'menu ini';

                    return "Peran Anda hanya bisa melihat {$name}, tidak bisa mengubah.";
                }
            }
        }
        $name = Access::AREAS[$areas[0] ?? ''] ?? 'menu ini';

        return "Peran Anda tidak punya akses ke {$name}.";
    }
}
