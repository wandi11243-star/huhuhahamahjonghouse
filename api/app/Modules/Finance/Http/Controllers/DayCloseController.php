<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Controllers;

use App\Exceptions\DomainFail;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Finance\Http\Requests\CloseDayRequest;
use App\Modules\Finance\Services\DayClose;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DayCloseController extends Controller
{
    public function __construct(private readonly DayClose $close, private readonly SettingsService $settings) {}

    public function preview(Request $request): JsonResponse
    {
        $day = (string) $request->query('day', $this->settings->today());
        validator(['day' => $day], ['day' => ['date_format:Y-m-d']])->validate();
        if ($request->user('staff')->role !== 'owner' && $day !== $this->settings->today()) {
            throw DomainFail::forbidden('Kasir hanya bisa menutup hari ini.');
        }

        return ApiResponse::ok($this->close->preview($day));
    }

    public function store(CloseDayRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $data = $request->validated();
        $day = $data['day'] ?? $this->settings->today();

        return ApiResponse::ok($this->close->close(
            $day,
            array_map(intval(...), array_filter($data['actual'], fn (mixed $v): bool => $v !== null)),
            (string) ($data['note'] ?? ''),
            $staff,
        ));
    }

    public function reopen(Request $request): JsonResponse
    {
        $data = $request->validate(['day' => ['required', 'date_format:Y-m-d']]);
        $this->close->reopen($data['day'], $request->user('staff'));

        return ApiResponse::ok(['ok' => true]);
    }

    public function history(): JsonResponse
    {
        return ApiResponse::ok($this->close->history());
    }
}
