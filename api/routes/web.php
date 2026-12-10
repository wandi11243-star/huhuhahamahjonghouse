<?php

declare(strict_types=1);

use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

/*
 | Aplikasi Nuxt (SPA) disalin ke public/ oleh scripts/build.ps1. Setiap jalur halaman disajikan oleh
 | SpaController (cangkang + CSP). Jalur /api, /sanctum, /docs/api, dan /up tidak pernah dijawab dengan halaman.
 */
Route::get('/', SpaController::class);
Route::get('/{path}', SpaController::class)->where('path', '^(?!api(/|$)|sanctum(/|$)|docs/api|up$).*$');
