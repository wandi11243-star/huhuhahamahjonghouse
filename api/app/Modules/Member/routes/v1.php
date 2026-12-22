<?php

declare(strict_types=1);

use App\Modules\Member\Http\Controllers\LoyaltyController;
use App\Modules\Member\Http\Controllers\MemberController;
use App\Modules\Member\Http\Controllers\WalletController;
use Illuminate\Support\Facades\Route;

Route::middleware('member')->prefix('member')->group(function (): void {
    Route::get('wallet', [WalletController::class, 'show']);
    Route::post('redeem', [WalletController::class, 'redeemOwn']);
});

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('members', [MemberController::class, 'index']);
    Route::post('members', [MemberController::class, 'store']);
    Route::get('members/lookup', [MemberController::class, 'lookup']);
    Route::get('rewards', [LoyaltyController::class, 'rewards']);

    Route::prefix('members/{member}')->whereNumber('member')->middleware('area:member')->group(function (): void {
        Route::get('/', [MemberController::class, 'show']);
        Route::post('hours', [MemberController::class, 'buyHours'])->middleware('cashier');
        Route::post('redeem', [MemberController::class, 'redeem']);

        Route::middleware('cashier')->group(function (): void {
            Route::post('topup', [WalletController::class, 'topup']);
        });

        Route::middleware('owner:member')->group(function (): void {
            Route::post('refund', [WalletController::class, 'refund']);
            Route::post('points', [WalletController::class, 'points']);
            Route::post('voucher', [MemberController::class, 'voucher']);
        });

        // Foto tidak pantas boleh dihapus siapa pun yang mengelola menu Member.
        Route::post('photo/remove', [MemberController::class, 'removePhoto']);
    });

    Route::middleware('owner:loyalty')->group(function (): void {
        Route::post('rewards', [LoyaltyController::class, 'saveReward']);
        Route::get('loyalty/summary', [LoyaltyController::class, 'summary']);
    });
});
