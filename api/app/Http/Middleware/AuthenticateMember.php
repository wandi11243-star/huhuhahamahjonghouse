<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Auth\AuthSessions;
use App\Exceptions\DomainFail;
use App\Models\Member;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Hanya member yang sudah masuk dan tidak diblokir.
 */
class AuthenticateMember
{
    public function __construct(private readonly AuthSessions $sessions) {}

    public function handle(Request $request, Closure $next): Response
    {
        $member = $this->sessions->current($request, 'member');
        if (! $member instanceof Member) {
            throw DomainFail::notLoggedIn();
        }
        if ($member->blocked) {
            throw new DomainFail('Akun ini dinonaktifkan. Hubungi kasir.', 403, 'diblokir');
        }

        return $next($request);
    }
}
