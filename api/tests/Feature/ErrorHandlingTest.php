<?php

declare(strict_types=1);

use App\Exceptions\DomainFail;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Route;

it('does not write business failures (401, 403, 409...) to the error log', function (): void {
    $handler = app(ExceptionHandler::class);

    expect($handler->shouldReport(DomainFail::notLoggedIn()))->toBeFalse()
        ->and($handler->shouldReport(new RuntimeException('boom')))->toBeTrue();
});

it('answers a dangling foreign key reference with 422 instead of a server error', function (): void {
    Route::get('/api/_test/fk', function (): never {
        $pdo = new PDOException('FK');
        $pdo->errorInfo = ['23000', 1452, 'Cannot add or update a child row'];

        throw new QueryException('mysql', 'insert into x', [], $pdo);
    });

    $this->getJson('/api/_test/fk')->assertStatus(422)->assertJsonPath('error.code', 'rujukan_tidak_valid');
});

it('rejects a null byte in the query string with 422 instead of a server error', function (): void {
    financeActAs(financeStaff('owner', 'Pemilik'));

    $this->getJson('/api/v1/pos/finance/journals?from='.rawurlencode("2026-01-01\0x").'&to=2026-01-31')
        ->assertStatus(422)->assertJsonPath('error.code', 'validasi');
});

it('rejects a null byte inside a JSON body with 422', function (): void {
    $this->postJson('/api/v1/staff/login', ['username' => 'sari', 'password' => "11\x0011"])
        ->assertStatus(422)->assertJsonPath('error.code', 'validasi');
});
