<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Menolak input yang berisi karakter NUL dengan 422. Tanpa ini, aturan validasi tanggal Laravel
 * melempar ValueError dan server membalas 500 (ditemukan oleh pemindaian OWASP ZAP).
 */
class RejectNullBytes
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if ($this->hasNullByte($request->query->all()) || $this->hasNullByte($request->request->all()) || $this->hasNullByte($request->json()->all())) {
            return ApiResponse::error('validasi', 'Input berisi karakter yang tidak diizinkan.', 422);
        }

        return $next($request);
    }

    /**
     * @param  array<mixed>  $values
     */
    private function hasNullByte(array $values): bool
    {
        foreach ($values as $key => $value) {
            if (is_string($key) && str_contains($key, "\0")) {
                return true;
            }
            if (is_array($value) ? $this->hasNullByte($value) : (is_string($value) && str_contains($value, "\0"))) {
                return true;
            }
        }

        return false;
    }
}
