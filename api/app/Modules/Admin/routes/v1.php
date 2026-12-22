<?php

declare(strict_types=1);

use App\Modules\Admin\Http\Controllers\AdminController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('badges', [AdminController::class, 'badges']);
    Route::get('dashboard', [AdminController::class, 'dashboard']);
    Route::get('pricing', [AdminController::class, 'pricing']);
    Route::get('staff', [AdminController::class, 'staffList']);

    Route::post('members/{member}/tag', [AdminController::class, 'assignTag'])->whereNumber('member')->middleware('area:member');
    Route::post('members/{member}/tag/remove', [AdminController::class, 'removeTag'])->whereNumber('member')->middleware('area:member');
    Route::post('members/{member}/pin', [AdminController::class, 'resetPin'])->whereNumber('member')->middleware(['cashier', 'area:member']);

    Route::middleware('owner')->group(function (): void {
        // Akun dan peran staf hanya pemilik, supaya tidak ada yang bisa menaikkan aksesnya sendiri.
        Route::post('staff', [AdminController::class, 'staffSave']);
        Route::get('staff/roles', [AdminController::class, 'roles']);
        Route::post('staff/roles', [AdminController::class, 'roleSave']);
        Route::post('staff/roles/builtin', [AdminController::class, 'builtinRoleSave']);
        Route::post('staff/roles/{role}/delete', [AdminController::class, 'roleDelete'])->whereNumber('role');
    });
    Route::post('pricing', [AdminController::class, 'savePricing'])->middleware('owner:harga');
    Route::get('checks/money', [AdminController::class, 'moneyChecks'])->middleware('owner:cek');
    Route::post('members/{member}/block', [AdminController::class, 'block'])->whereNumber('member')->middleware('owner:member');
});
