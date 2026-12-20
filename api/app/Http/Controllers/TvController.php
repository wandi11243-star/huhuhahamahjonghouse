<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;

/**
 * Papan TV tanpa Nuxt (resources/views/tv.blade.php + resources/js/tv.js). Browser bawaan TV yang tua tidak bisa menjalankan
 * aplikasi Nuxt, jadi halaman ini hanya memakai ES5 dan CSS lama. Skripnya file terpisah (bukan inline dengan hash),
 * karena browser TV lama hanya mengenal CSP versi 1: hash diabaikan dan skrip inline ikut diblokir.
 */
class TvController extends Controller
{
    public function __invoke(): Response
    {
        return response(view('tv', ['fonts' => $this->fonts()])->render(), 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-cache',
            'Content-Security-Policy' => implode('; ', [
                "default-src 'self'",
                "script-src 'self'",
                "style-src 'self' 'unsafe-inline'",
                "img-src 'self' data: blob:",
                "connect-src 'self'",
                "object-src 'none'",
                "base-uri 'self'",
                "form-action 'none'",
                "frame-ancestors 'none'",
            ]),
        ]);
    }

    public function script(): Response
    {
        return response(File::get(resource_path('js/tv.js')), 200, [
            'Content-Type' => 'application/javascript; charset=UTF-8',
            'Cache-Control' => 'no-cache',
        ]);
    }

    /**
     * Font aplikasi (Baloo 2 dan Plus Jakarta Sans) dari CSS hasil build Nuxt. Nama filenya berganti tiap build,
     * jadi aturan @font-face diambil dari CSS itu, tanpa sisa CSS aplikasi yang tidak dimengerti browser TV lama.
     */
    private function fonts(): string
    {
        $file = collect(File::glob(public_path('_nuxt/entry.*.css')))->first();
        if (! is_string($file) || preg_match_all('#@font-face\{[^}]*\}#', File::get($file), $m) === 0) {
            return '';
        }

        return collect($m[0])
            ->filter(fn (string $rule): bool => (bool) preg_match('#font-family:"(Baloo 2|Plus Jakarta Sans)"#', $rule))
            ->map(fn (string $rule): string => str_replace('url(./fonts/', 'url(/_nuxt/fonts/', $rule))
            ->implode("\n");
    }
}
