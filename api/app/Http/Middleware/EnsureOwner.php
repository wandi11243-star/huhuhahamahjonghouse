<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\StaffRole;
use App\Exceptions\DomainFail;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Hanya pemilik. Dipasang setelah AuthenticateStaff.
 */
class EnsureOwner
{
    public function handle(Request $request, Closure $next): Response
    {
        $staff = $request->user('staff');
        if ($staff === null || $staff->role !== StaffRole::Owner->value) {
            throw DomainFail::forbidden('Hanya pemilik yang bisa melakukan ini.');
        }

        return $next($request);
    }
}
