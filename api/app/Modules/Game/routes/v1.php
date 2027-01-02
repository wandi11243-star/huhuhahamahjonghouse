<?php

declare(strict_types=1);

use App\Modules\Game\Http\Controllers\EventController;
use App\Modules\Game\Http\Controllers\GameController;
use App\Modules\Game\Http\Controllers\PlayController;
use App\Modules\Game\Http\Controllers\RankController;
use App\Modules\Game\Http\Controllers\TilePhotoController;
use Illuminate\Support\Facades\Route;

Route::prefix('play')->group(function (): void {
    Route::get('table/{code}', [PlayController::class, 'table']);

    Route::middleware('member')->group(function (): void {
        Route::post('join', [PlayController::class, 'join']);
        Route::post('start', [PlayController::class, 'start'])->middleware('throttle:10,1,play-start');
        Route::post('guest', [PlayController::class, 'guest']);
        Route::post('leave', [PlayController::class, 'leave']);
        Route::post('kick', [PlayController::class, 'kick']);
        Route::post('setup', [PlayController::class, 'setup']);
        Route::post('preview', [PlayController::class, 'preview']);
        Route::post('tile-photo', [TilePhotoController::class, 'member']);
        Route::post('hand', [PlayController::class, 'hand']);
        Route::post('hand/{hand}/cancel', [PlayController::class, 'cancel'])->whereNumber('hand');
        Route::post('end', [PlayController::class, 'end']);
    });
});

Route::get('member/card', [PlayController::class, 'card'])->middleware('member');
Route::get('public/leaderboard', [PlayController::class, 'leaderboard']);
Route::get('public/rules', [PlayController::class, 'rules']);

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('checks/game', [GameController::class, 'checks'])->middleware('area:game,cek');
    Route::middleware('area:game')->group(function (): void {
        Route::get('games', [GameController::class, 'index']);
        Route::post('tile-photo', [TilePhotoController::class, 'staff']);
        Route::get('games/{game}', [GameController::class, 'show'])->whereNumber('game');
        Route::post('tables/{table}/game', [GameController::class, 'open'])->whereNumber('table');
        Route::post('games/{game}/seat', [GameController::class, 'seat'])->whereNumber('game');
        Route::post('games/{game}/setup', [GameController::class, 'setup'])->whereNumber('game');
        Route::post('games/{game}/preview', [GameController::class, 'preview'])->whereNumber('game');
        Route::post('games/{game}/hand', [GameController::class, 'hand'])->whereNumber('game');
        Route::post('games/{game}/end', [GameController::class, 'end'])->whereNumber('game');
        Route::get('hands', [GameController::class, 'hands']);
        Route::get('hands/members', [GameController::class, 'handMembers']);
        Route::post('hands/{hand}/edit', [GameController::class, 'edit'])->whereNumber('hand');
        Route::post('hands/{hand}/void', [GameController::class, 'voidHand'])->whereNumber('hand');
        Route::post('hands/{hand}/restore', [GameController::class, 'restoreHand'])->whereNumber('hand');
        Route::post('hands/{hand}/approve', [GameController::class, 'approve'])->whereNumber('hand');
    });

    Route::middleware('owner:cek')->group(function (): void {
        Route::post('checks/pattern', [GameController::class, 'decidePattern']);
        Route::post('checks/exclusion/remove', [GameController::class, 'removeExclusion']);
    });
    Route::middleware('owner:aturan')->group(function (): void {
        Route::post('rules', [GameController::class, 'saveRule']);
        Route::post('rules/{rule}/archive', [GameController::class, 'archiveRule'])->whereNumber('rule');
    });
    Route::middleware('owner:peringkat')->group(function (): void {
        Route::post('seasons/{season}/award', [GameController::class, 'award']);
        Route::get('ranks', [RankController::class, 'index']);
        Route::get('ranks/members/{member}', [RankController::class, 'member'])->whereNumber('member');
        Route::post('ranks/reset', [RankController::class, 'reset']);
        Route::post('ranks/hide', [RankController::class, 'hide']);
        Route::post('ranks/changes/{change}/undo', [RankController::class, 'undo'])->whereNumber('change');
    });
});

Route::prefix('public/events')->group(function (): void {
    Route::get('/', [EventController::class, 'publicList']);
    Route::get('{event}', [EventController::class, 'publicShow'])->whereNumber('event');
    Route::middleware('member')->group(function (): void {
        Route::post('{event}/signup', [EventController::class, 'signup'])->whereNumber('event');
        Route::post('{event}/cancel', [EventController::class, 'cancel'])->whereNumber('event');
    });
});

Route::prefix('pos/events')->middleware(['staff', 'area:game'])->group(function (): void {
    Route::get('/', [EventController::class, 'index']);
    Route::get('{event}', [EventController::class, 'show'])->whereNumber('event');
    Route::post('{event}/players', [EventController::class, 'player'])->whereNumber('event');

    Route::middleware('owner:game')->group(function (): void {
        Route::post('/', [EventController::class, 'save']);
        Route::post('{event}/status', [EventController::class, 'status'])->whereNumber('event');
        Route::post('{event}/round', [EventController::class, 'round'])->whereNumber('event');
        Route::post('{event}/round/finish', [EventController::class, 'finishRound'])->whereNumber('event');
    });
});
