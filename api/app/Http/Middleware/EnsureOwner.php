<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Auth\Access;
use App\Enums\StaffRole;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Hanya pemilik. Dipasang setelah AuthenticateStaff.
 * Dengan nama menu (misalnya owner:harga), peran yang diberi izin menu itu oleh pemilik juga boleh:
 * membaca perlu "lihat", mengubah perlu "kelola". Peran bawaan yang menunya tidak diubah pemilik tetap tidak boleh.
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
            $need = $request->isMethodSafe() ? Access::VIEW : Access::MANAGE;
            $best = Access::NONE;
            foreach ($areas as $area) {
                $best = max($best, Access::ownerLevel($staff, $area));
            }
            if ($best < $need) {
                $known = $areas !== [] && ($staff->role_id !== null || $best > Access::NONE);
                throw DomainFail::forbidden($known ? EnsureArea::message($request, $areas, $staff) : 'Hanya pemilik yang bisa melakukan ini.');
            }
        }

        return $next($request);
    }
}
