<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Member\Http\Requests\RewardRequest;
use App\Modules\Member\Services\RewardService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class LoyaltyController extends Controller
{
    public function __construct(private readonly RewardService $rewards) {}

    public function rewards(): JsonResponse
    {
        return ApiResponse::ok($this->rewards->catalog());
    }

    public function saveReward(RewardRequest $request): JsonResponse
    {
        $this->rewards->save($request->validated());

        return ApiResponse::ok(['saved' => true]);
    }

    public function summary(): JsonResponse
    {
        return ApiResponse::ok($this->rewards->summary());
    }
}
