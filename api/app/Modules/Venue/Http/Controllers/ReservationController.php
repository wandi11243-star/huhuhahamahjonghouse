<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Venue\Http\Requests\ReservationDpRequest;
use App\Modules\Venue\Http\Requests\ReservationRequest;
use App\Modules\Venue\Http\Requests\ReservationStatusRequest;
use App\Modules\Venue\Services\ReservationService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReservationController extends Controller
{
    public function __construct(private readonly ReservationService $reservations) {}

    public function index(Request $request, SettingsService $settings): JsonResponse
    {
        $day = (string) $request->query('day', $settings->today());
        $days = min(14, max(1, (int) $request->query('days', 1)));
        validator(['day' => $day], ['day' => ['date_format:Y-m-d']])->validate();

        return ApiResponse::ok($this->reservations->list($day, $days));
    }

    public function save(ReservationRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->reservations->save($request->validated(), $staff);

        return ApiResponse::ok(['saved' => true]);
    }

    public function status(ReservationStatusRequest $request, int $reservation): JsonResponse
    {
        $this->reservations->setStatus($reservation, (string) $request->validated('status'));

        return ApiResponse::ok(['saved' => true]);
    }

    public function dp(ReservationDpRequest $request, int $reservation): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $amount = $request->validated('amount');
        $this->reservations->dp($reservation, $amount === null ? null : (int) $amount, (string) ($request->validated('method') ?? 'tunai'), $request->validated('action'), $staff);

        return ApiResponse::ok(['saved' => true]);
    }
}
