<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Pos\Http\Requests\ExtendSessionRequest;
use App\Modules\Pos\Http\Requests\MoveTableRequest;
use App\Modules\Pos\Http\Requests\StartTableRequest;
use App\Modules\Pos\Http\Requests\TableAdminRequest;
use App\Modules\Pos\Services\TableService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TableController extends Controller
{
    public function __construct(private readonly TableService $tables) {}

    public function board(Request $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return ApiResponse::ok($this->tables->board($staff));
    }

    public function start(StartTableRequest $request, int $table): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return ApiResponse::ok(['bill_id' => $this->tables->start($table, $request->validated(), $staff)], status: 201);
    }

    public function extend(ExtendSessionRequest $request, int $session): JsonResponse
    {
        $this->tables->extend($session, (int) $request->validated('minutes'));

        return ApiResponse::ok(['ok' => true]);
    }

    public function clean(int $table): JsonResponse
    {
        $this->tables->clean($table);

        return ApiResponse::ok(['ok' => true]);
    }

    public function move(MoveTableRequest $request, int $table): JsonResponse
    {
        $this->tables->move($table, (int) $request->validated('to'));

        return ApiResponse::ok(['ok' => true]);
    }

    public function stop(int $session): JsonResponse
    {
        return ApiResponse::ok(['bill_id' => $this->tables->stop($session)]);
    }

    public function adminList(): JsonResponse
    {
        return ApiResponse::ok($this->tables->adminList());
    }

    public function adminSave(TableAdminRequest $request): JsonResponse
    {
        $this->tables->adminSave($request->validated());

        return ApiResponse::ok(['ok' => true]);
    }
}
