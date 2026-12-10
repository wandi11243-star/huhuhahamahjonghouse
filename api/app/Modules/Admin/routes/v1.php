<?php

declare(strict_types=1);

use App\Modules\Admin\Http\Controllers\AdminController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('badges', [AdminController::class, 'badges']);
    Route::get('dashboard', [AdminController::class, 'dashboard']);
    Route::get('pricing', [AdminController::class, 'pricing']);
    Route::get('staff', [AdminController::class, 'staffList']);

    Route::post('members/{member}/tag', [AdminController::class, 'assignTag'])->whereNumber('member');
    Route::post('members/{member}/tag/remove', [AdminController::class, 'removeTag'])->whereNumber('member');
    Route::post('members/{member}/pin', [AdminController::class, 'resetPin'])->whereNumber('member')->middleware('cashier');

    Route::middleware('owner')->group(function (): void {
        Route::post('staff', [AdminController::class, 'staffSave']);
        Route::post('pricing', [AdminController::class, 'savePricing']);
        Route::get('checks/money', [AdminController::class, 'moneyChecks']);
        Route::post('members/{member}/block', [AdminController::class, 'block'])->whereNumber('member');
    });
});
