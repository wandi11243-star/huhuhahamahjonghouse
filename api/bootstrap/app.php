<?php

declare(strict_types=1);

use App\Exceptions\DomainFail;
use App\Http\Middleware\AuthenticateMember;
use App\Http\Middleware\AuthenticateStaff;
use App\Http\Middleware\EnsureArea;
use App\Http\Middleware\EnsureCashier;
use App\Http\Middleware\EnsureOwner;
use App\Http\Middleware\RejectNullBytes;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\StaffOnAdminSite;
use App\Support\ApiResponse;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(SecurityHeaders::class);
        $middleware->api(prepend: [StaffOnAdminSite::class, RejectNullBytes::class]);
        // Login dan peran dicek sebelum model dicari, supaya orang tanpa izin selalu dapat 401 atau 403 dan tidak bisa
        // menebak ID mana yang ada lewat beda 404.
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: AuthenticateStaff::class);
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: AuthenticateMember::class);
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: EnsureCashier::class);
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: EnsureOwner::class);
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: EnsureArea::class);
        $middleware->alias([
            'member' => AuthenticateMember::class,
            'staff' => AuthenticateStaff::class,
            'cashier' => EnsureCashier::class,
            'owner' => EnsureOwner::class,
            'area' => EnsureArea::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Kegagalan bisnis yang sudah dijawab dengan benar (401, 403, 409...) bukan galat server: tidak ditulis ke log.
        // Tanpa ini setiap permintaan tak berhak menulis jejak tumpukan, dan log bisa membengkak ratusan MB.
        $exceptions->dontReport(DomainFail::class);

        $isApi = fn (Request $r): bool => $r->is('api/*');

        $exceptions->render(fn (DomainFail $e, Request $r) => $isApi($r)
            ? ApiResponse::error($e->errorCode, $e->getMessage(), $e->status)
            : null);
        $exceptions->render(fn (ValidationException $e, Request $r) => $isApi($r)
            ? ApiResponse::error('validasi', $e->validator->errors()->first(), 422, $e->errors())
            : null);
        $exceptions->render(fn (AuthenticationException $e, Request $r) => $isApi($r)
            ? ApiResponse::error('belum_masuk', 'Silakan masuk dulu.', 401)
            : null);
        $exceptions->render(fn (UniqueConstraintViolationException $e, Request $r) => $isApi($r)
            ? ApiResponse::error('duplikat', 'Data ini sudah dipakai.', 409)
            : null);
        // Jaring pengaman: ID rujukan yang tidak ada (FK, kode MySQL 1452) adalah salah input, bukan galat server.
        $exceptions->render(fn (QueryException $e, Request $r) => $isApi($r) && ($e->errorInfo[1] ?? null) === 1452
            ? ApiResponse::error('rujukan_tidak_valid', 'Data yang dirujuk tidak ada.', 422)
            : null);
        $exceptions->render(fn (ModelNotFoundException|NotFoundHttpException $e, Request $r) => $isApi($r)
            ? ApiResponse::error('tidak_ditemukan', 'Data tidak ditemukan.', 404)
            : null);
        $exceptions->render(fn (TooManyRequestsHttpException $e, Request $r) => $isApi($r)
            ? ApiResponse::error('terlalu_sering', 'Terlalu sering mencoba. Tunggu sebentar lalu coba lagi.', 429)
            : null);
        $exceptions->render(fn (HttpExceptionInterface $e, Request $r) => $isApi($r)
            ? ApiResponse::error('http_'.$e->getStatusCode(), $e->getStatusCode() === 403 ? 'Anda tidak punya akses.' : 'Permintaan tidak bisa diproses.', $e->getStatusCode())
            : null);
        // Error tak terduga: pesan umum, tanpa stack trace (detail ada di log).
        $exceptions->render(fn (Throwable $e, Request $r) => $isApi($r) && ! config('app.debug')
            ? ApiResponse::error('server', 'Terjadi gangguan di server. Coba lagi.', 500)
            : null);
    })->create();
