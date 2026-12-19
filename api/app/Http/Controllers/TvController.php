<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;

/**
 * Papan TV tanpa Nuxt (resources/views/tv.blade.php). Browser bawaan TV yang tua tidak bisa menjalankan aplikasi Nuxt,
 * jadi halaman ini hanya memakai ES5 dan CSS lama. Skrip dan gaya inline diizinkan lewat hash SHA-256.
 */
class TvController extends Controller
{
    public function __invoke(): Response
    {
        $html = view('tv', ['fonts' => $this->fonts()])->render();

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-cache',
            'Content-Security-Policy' => implode('; ', [
                "default-src 'self'",
                'script-src '.$this->hash('script', $html),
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

    private function hash(string $tag, string $html): string
    {
        $hashes = ["'self'"];
        if (preg_match_all("#<{$tag}>(.*?)</{$tag}>#s", $html, $m) > 0) {
            foreach ($m[1] as $body) {
                $hashes[] = "'sha256-".base64_encode(hash('sha256', $body, true))."'";
            }
        }

        return implode(' ', $hashes);
    }
}
