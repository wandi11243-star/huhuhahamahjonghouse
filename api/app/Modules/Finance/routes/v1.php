<?php

declare(strict_types=1);

use App\Modules\Finance\Http\Controllers\DayCloseController;
use App\Modules\Finance\Http\Controllers\FinanceController;
use App\Modules\Finance\Http\Controllers\ReportController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos/finance')->middleware(['staff', 'cashier'])->group(function (): void {
    Route::get('accounts', [FinanceController::class, 'accounts']);
    Route::post('cash', [FinanceController::class, 'cash']);
    Route::get('close', [DayCloseController::class, 'preview']);
    Route::post('close', [DayCloseController::class, 'store']);

    Route::middleware('owner')->group(function (): void {
        Route::post('accounts', [FinanceController::class, 'saveAccount']);
        Route::post('manual', [FinanceController::class, 'manual']);
        Route::post('reopen', [DayCloseController::class, 'reopen']);
        Route::get('closes', [DayCloseController::class, 'history']);
        Route::get('pl', [ReportController::class, 'profitLoss']);
        Route::get('balance', [ReportController::class, 'balance']);
        Route::get('ledger', [ReportController::class, 'ledger']);
        Route::get('journals', [ReportController::class, 'journals']);
        Route::get('cashflow', [ReportController::class, 'cashflow']);
    });
});
