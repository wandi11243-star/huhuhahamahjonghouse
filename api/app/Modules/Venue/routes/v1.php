<?php

declare(strict_types=1);

use App\Modules\Venue\Http\Controllers\ReservationController;
use App\Modules\Venue\Http\Controllers\SettingsController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('settings', [SettingsController::class, 'show']);
    Route::middleware('area:reservasi')->group(function (): void {
        Route::get('reservations', [ReservationController::class, 'index']);
        Route::post('reservations', [ReservationController::class, 'save']);
        Route::post('reservations/{reservation}/status', [ReservationController::class, 'status'])->whereNumber('reservation');
        Route::post('reservations/{reservation}/dp', [ReservationController::class, 'dp'])->whereNumber('reservation')->middleware('cashier');
    });

    // Pengaturan aturan main juga disimpan di sini; isinya dibatasi per menu di SettingsController.
    Route::post('settings', [SettingsController::class, 'update'])->middleware('owner:pengaturan,aturan');
    Route::middleware('owner:pengaturan')->group(function (): void {
        Route::get('settings/vision', [SettingsController::class, 'vision']);
        Route::post('settings/vision', [SettingsController::class, 'saveVision'])->middleware('throttle:10,1,vision-key');
        Route::get('audit', [SettingsController::class, 'audit']);
    });
});
