<?php

declare(strict_types=1);

use App\Modules\Auth\Http\Controllers\MemberAuthController;
use App\Modules\Auth\Http\Controllers\StaffAuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('member')->group(function (): void {
    Route::post('register', [MemberAuthController::class, 'register'])->middleware('throttle:register');
    Route::post('login', [MemberAuthController::class, 'login'])->middleware('throttle:login');
    Route::post('login-tag', [MemberAuthController::class, 'loginTag'])->middleware('throttle:login');
    Route::post('logout', [MemberAuthController::class, 'logout']);

    Route::middleware('member')->group(function (): void {
        Route::get('me', [MemberAuthController::class, 'me']);
        Route::post('avatar', [MemberAuthController::class, 'avatar']);
        Route::post('photo', [MemberAuthController::class, 'photo'])->middleware('throttle:20,10,member-photo');
    });
});

Route::prefix('staff')->group(function (): void {
    Route::get('status', [StaffAuthController::class, 'status']);
    Route::post('setup', [StaffAuthController::class, 'setup'])->middleware('throttle:setup');
    Route::post('login', [StaffAuthController::class, 'login'])->middleware('throttle:login');
    Route::post('logout', [StaffAuthController::class, 'logout']);
});
