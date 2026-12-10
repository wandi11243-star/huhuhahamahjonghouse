<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;

/**
 * Menyajikan cangkang aplikasi Nuxt (public/app.html, disalin oleh scripts/build.ps1).
 * Skrip inline di cangkang diizinkan lewat hash SHA-256, dihitung dari isi file, jadi tidak perlu 'unsafe-inline'.
 */
class SpaController extends Controller
{
    public function __invoke(): Response
    {
        $file = config('huhuhaha.spa_shell') ?: public_path('app.html');
        abort_unless(File::exists($file), 404);
        $html = File::get($file);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-cache',
            'Content-Security-Policy' => $this->policy($html),
        ]);
    }

    private function policy(string $html): string
    {
        $hashes = [];
        if (preg_match_all('#<script(?![^>]*\bsrc=)(?![^>]*type="application/json")[^>]*>(.*?)</script>#s', $html, $m) > 0) {
            foreach ($m[1] as $body) {
                $hashes[] = "'sha256-".base64_encode(hash('sha256', $body, true))."'";
            }
        }
        $script = implode(' ', ["'self'", ...array_unique($hashes)]);

        return implode('; ', [
            "default-src 'self'",
            "script-src {$script} 'report-sample'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob:",
            "font-src 'self' data:",
            "connect-src 'self'",
            "manifest-src 'self'",
            "worker-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ]);
    }
}
