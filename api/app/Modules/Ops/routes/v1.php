<?php

declare(strict_types=1);

use App\Modules\Ops\Http\Controllers\OrderController;
use App\Modules\Ops\Http\Controllers\QueueController;
use App\Modules\Ops\Http\Controllers\ShiftController;
use Illuminate\Support\Facades\Route;

Route::prefix('play')->group(function (): void {
    Route::post('call', [OrderController::class, 'call'])->middleware('throttle:60,1');
    Route::get('menu', [OrderController::class, 'menu']);
    Route::post('order', [OrderController::class, 'order'])->middleware('throttle:30,1');
    Route::get('bill/{code}', [OrderController::class, 'bill']);
});

Route::prefix('public')->group(function (): void {
    Route::get('queue', [QueueController::class, 'publicQueue']);
    // Batas longgar: banyak HP di venue berbagi satu alamat Wi-Fi.
    Route::get('home', [QueueController::class, 'home'])->middleware('throttle:120,1,public-home');
    Route::get('venue', [QueueController::class, 'venue']);
    Route::get('tv', [QueueController::class, 'tv']);
    Route::get('player/{nickname}', [QueueController::class, 'player']);
    Route::get('photo/{code}.jpg', [QueueController::class, 'photo'])->where('code', 'f-[a-z0-9]{14}');
    Route::get('tag/{code}', [QueueController::class, 'tag']);
});

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('orders', [OrderController::class, 'index'])->middleware('area:pesanan');
    Route::post('orders/status', [OrderController::class, 'status'])->middleware('area:pesanan');
    Route::post('orders/confirm', [OrderController::class, 'confirm'])->middleware('area:pesanan');
    Route::post('orders/sent', [OrderController::class, 'sent'])->middleware('area:pesanan,meja');
    Route::post('orders/remove', [OrderController::class, 'remove'])->middleware('area:pesanan,meja');
    Route::get('vendor/recap', [OrderController::class, 'vendorRecap'])->middleware('area:pesanan,harga');
    Route::get('vendor/orders', [OrderController::class, 'vendorOrders'])->middleware('area:pesanan,harga');
    Route::post('calls/{call}/done', [OrderController::class, 'callDone'])->whereNumber('call');

    Route::get('queue', [QueueController::class, 'index'])->middleware('area:reservasi');
    Route::post('queue', [QueueController::class, 'store'])->middleware('area:reservasi');
    Route::post('queue/{entry}/status', [QueueController::class, 'status'])->whereNumber('entry')->middleware('area:reservasi');

    Route::get('shifts/me', [ShiftController::class, 'mine'])->middleware('cashier');
    Route::post('shifts/open', [ShiftController::class, 'open'])->middleware('cashier');
    Route::post('shifts/close', [ShiftController::class, 'close'])->middleware('cashier');

    Route::middleware('owner:laporan')->group(function (): void {
        Route::get('shifts', [ShiftController::class, 'index']);
    });
});
