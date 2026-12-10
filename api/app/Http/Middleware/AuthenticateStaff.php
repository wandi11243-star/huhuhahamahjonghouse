<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Auth\AuthSessions;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Hanya staf aktif yang sudah masuk. Peran dicek terpisah oleh EnsureCashier dan EnsureOwner.
 */
class AuthenticateStaff
{
    public function __construct(private readonly AuthSessions $sessions) {}

    public function handle(Request $request, Closure $next): Response
    {
        $staff = $this->sessions->current($request, 'staff');
        if (! $staff instanceof Staff || ! $staff->active) {
            throw DomainFail::notLoggedIn();
        }

        return $next($request);
    }
}
