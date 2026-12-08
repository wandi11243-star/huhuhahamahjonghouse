<?php

declare(strict_types=1);

use App\Http\Controllers\Api\HealthController;
use Illuminate\Support\Facades\Route;

/*
| Semua rute di bawah /api/v1. Grup "web" dipakai karena autentikasi memakai session + cookie + CSRF
| (SPA satu domain), bukan token. Setiap modul menaruh rutenya di app/Modules/<Nama>/routes/v1.php.
*/
Route::prefix('v1')->middleware('web')->group(function (): void {
    Route::get('/health', HealthController::class)->name('health');

    foreach (glob(app_path('Modules/*/routes/v1.php')) ?: [] as $file) {
        require $file;
    }
});
