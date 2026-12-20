<?php

declare(strict_types=1);

use App\Http\Controllers\SpaController;
use App\Http\Controllers\TvController;
use Illuminate\Support\Facades\Route;

/*
 | Aplikasi Nuxt (SPA) disalin ke public/ oleh scripts/build.ps1. Setiap jalur halaman disajikan oleh
 | SpaController (cangkang + CSP). Jalur /api, /sanctum, /docs/api, dan /up tidak pernah dijawab dengan halaman.
 |
 | Tanpa middleware web: cangkang tidak memakai session, dan jawabannya tidak boleh membawa cookie. Service worker mengambil "/"
 | di belakang layar saat aplikasi pertama dibuka; cookie dari jawaban itu bisa menimpa cookie login yang baru dibuat.
 */
Route::withoutMiddleware('web')->group(function (): void {
    Route::get('/', SpaController::class);
    // Papan TV berdiri sendiri (ES5), supaya jalan di browser bawaan TV yang tua.
    Route::get('/tv', TvController::class);
    Route::get('/tv.js', [TvController::class, 'script']);
    Route::get('/{path}', SpaController::class)->where('path', '^(?!api(/|$)|sanctum(/|$)|docs/api|up$).*$');
});
