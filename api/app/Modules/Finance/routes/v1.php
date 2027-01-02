<?php

declare(strict_types=1);

use App\Modules\Finance\Http\Controllers\DayCloseController;
use App\Modules\Finance\Http\Controllers\FinanceController;
use App\Modules\Finance\Http\Controllers\ReportController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos/finance')->middleware(['staff', 'cashier'])->group(function (): void {
    Route::get('accounts', [FinanceController::class, 'accounts'])->middleware('area:laporan');
    Route::post('cash', [FinanceController::class, 'cash'])->middleware('area:laporan');
    Route::get('close', [DayCloseController::class, 'preview'])->middleware('area:tutup');
    Route::post('close', [DayCloseController::class, 'store'])->middleware('area:tutup');

    Route::middleware('owner:laporan')->group(function (): void {
        Route::post('accounts', [FinanceController::class, 'saveAccount']);
        Route::post('manual', [FinanceController::class, 'manual']);
        Route::post('reopen', [DayCloseController::class, 'reopen']);
        Route::get('closes', [DayCloseController::class, 'history']);
        Route::get('pl', [ReportController::class, 'profitLoss']);
        Route::get('balance', [ReportController::class, 'balance']);
        Route::get('ledger', [ReportController::class, 'ledger']);
        Route::get('journals', [ReportController::class, 'journals']);
        Route::post('journals/{journal}/delete', [FinanceController::class, 'deleteJournal'])->whereNumber('journal');
        Route::get('deleted', [FinanceController::class, 'deletedJournals']);
        Route::post('deleted/{deleted}/restore', [FinanceController::class, 'restoreJournal'])->whereNumber('deleted');
        Route::get('cashflow', [ReportController::class, 'cashflow']);
    });
});
