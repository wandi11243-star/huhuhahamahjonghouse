<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\StaffRole;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Hanya pemilik. Dipasang setelah AuthenticateStaff.
 * Dengan nama menu (misalnya owner:harga), peran buatan yang diberi izin menu itu juga boleh:
 * membaca perlu "lihat", mengubah perlu "kelola". Peran bawaan kasir dan lantai tetap tidak boleh.
 */
class EnsureOwner
{
    public function handle(Request $request, Closure $next, string ...$areas): Response
    {
        $staff = $request->user('staff');
        if (! $staff instanceof Staff) {
            throw DomainFail::forbidden('Hanya pemilik yang bisa melakukan ini.');
        }
        if ($staff->role !== StaffRole::Owner->value) {
            if ($areas === [] || $staff->role_id === null) {
                throw DomainFail::forbidden('Hanya pemilik yang bisa melakukan ini.');
            }
            if (! EnsureArea::allows($staff, $request, $areas)) {
                throw DomainFail::forbidden(EnsureArea::message($request, $areas, $staff));
            }
        }

        return $next($request);
    }
}
