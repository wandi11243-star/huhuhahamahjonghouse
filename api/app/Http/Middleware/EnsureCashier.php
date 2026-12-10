<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\StaffRole;
use App\Exceptions\DomainFail;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Kasir dan pemilik. Staf lantai tidak memegang uang. Dipasang setelah AuthenticateStaff.
 */
class EnsureCashier
{
    public function handle(Request $request, Closure $next): Response
    {
        $staff = $request->user('staff');
        if ($staff === null || $staff->role === StaffRole::Floor->value) {
            throw DomainFail::forbidden('Staf lantai tidak bisa melakukan ini. Minta kasir.');
        }

        return $next($request);
    }
}
