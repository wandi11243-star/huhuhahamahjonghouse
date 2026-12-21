<?php

declare(strict_types=1);

use App\Modules\Finance\Http\Controllers\ReportController;
use App\Modules\Pos\Http\Controllers\BillController;
use App\Modules\Pos\Http\Controllers\PaymentController;
use App\Modules\Pos\Http\Controllers\TableController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('tables', [TableController::class, 'board']);
    Route::middleware('area:meja')->group(function (): void {
        Route::post('tables/{table}/start', [TableController::class, 'start'])->whereNumber('table');
        Route::post('tables/{table}/clean', [TableController::class, 'clean'])->whereNumber('table');
        Route::post('tables/{table}/move', [TableController::class, 'move'])->whereNumber('table');
        Route::post('sessions/{session}/extend', [TableController::class, 'extend'])->whereNumber('session');
        Route::post('sessions/{session}/stop', [TableController::class, 'stop'])->whereNumber('session');
    });

    Route::middleware('owner:pengaturan')->group(function (): void {
        Route::get('tables/admin', [TableController::class, 'adminList']);
        Route::post('tables/admin', [TableController::class, 'adminSave']);
    });

    Route::get('bills/history', [PaymentController::class, 'history'])->middleware(['cashier', 'area:laporan']);
    Route::get('report/sales', [ReportController::class, 'sales'])->middleware(['cashier', 'area:laporan,tutup']);
    Route::post('bills', [BillController::class, 'create'])->middleware('area:meja');
    Route::prefix('bills/{bill}')->whereNumber(['bill', 'item'])->middleware('area:meja')->group(function (): void {
        Route::get('/', [BillController::class, 'show']);
        Route::post('member', [BillController::class, 'member']);
        Route::post('label', [BillController::class, 'label']);
        Route::post('items', [BillController::class, 'addItem']);
        Route::post('custom', [BillController::class, 'custom']);
        Route::post('items/{item}/qty', [BillController::class, 'qty']);
        Route::post('discount', [BillController::class, 'discount'])->middleware('cashier');
        Route::post('pay', [PaymentController::class, 'pay'])->middleware('cashier');
        Route::post('split', [BillController::class, 'split']);
        Route::post('prepay', [PaymentController::class, 'prepay'])->middleware('cashier');
        Route::post('prepay/{payment}/cancel', [PaymentController::class, 'cancelPrepay'])->whereNumber('payment')->middleware('cashier');
        Route::post('void', [PaymentController::class, 'void'])->middleware('cashier');
        Route::post('reward', [PaymentController::class, 'reward']);
        Route::post('voucher', [PaymentController::class, 'voucher']);
        Route::post('adjustments/{adjustment}/remove', [PaymentController::class, 'removeAdjustment'])->whereNumber('adjustment');
    });
});
