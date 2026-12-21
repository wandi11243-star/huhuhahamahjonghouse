<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\AdminSite;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * API staf tidak ada di domain utama bila kasir sudah dipindah ke subdomain admin (lihat AdminSite).
 */
class StaffOnAdminSite
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (AdminSite::isMainSite($request) && AdminSite::isStaffPath($request)) {
            return ApiResponse::error('tidak_ditemukan', 'Halaman tidak ditemukan.', 404);
        }

        return $next($request);
    }
}
