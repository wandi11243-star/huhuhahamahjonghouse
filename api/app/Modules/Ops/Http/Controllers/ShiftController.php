<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Finance\Http\Requests\DateRangeRequest;
use App\Modules\Ops\Http\Requests\ShiftCloseRequest;
use App\Modules\Ops\Http\Requests\ShiftOpenRequest;
use App\Modules\Ops\Services\AttendanceService;
use App\Modules\Ops\Services\ShiftService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ShiftController extends Controller
{
    public function __construct(private readonly ShiftService $shifts, private readonly AttendanceService $attendance) {}

    public function mine(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->shifts->mine($this->staffId($request)));
    }

    public function open(ShiftOpenRequest $request): JsonResponse
    {
        $this->shifts->open($this->staffId($request), (int) $request->validated('opening_cash'));

        return ApiResponse::ok(['opened' => true]);
    }

    public function close(ShiftCloseRequest $request): JsonResponse
    {
        return ApiResponse::ok($this->shifts->close($this->staffId($request), (int) $request->validated('counted'), (string) $request->validated('note', '')));
    }

    public function index(): JsonResponse
    {
        return ApiResponse::ok($this->shifts->recent());
    }

    public function attendance(Request $request): JsonResponse
    {
        $day = $request->query('day');
        validator(['day' => $day], ['day' => ['nullable', 'date_format:Y-m-d']])->validate();

        return ApiResponse::ok($this->attendance->day($this->staffId($request), $day !== null ? (string) $day : null));
    }

    public function clock(Request $request): JsonResponse
    {
        return ApiResponse::ok(['in' => $this->attendance->clock($this->staffId($request))]);
    }

    public function summary(DateRangeRequest $request): JsonResponse
    {
        return ApiResponse::ok($this->attendance->summary((string) $request->validated('from'), (string) $request->validated('to')));
    }

    private function staffId(Request $request): int
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return (int) $staff->id;
    }
}
