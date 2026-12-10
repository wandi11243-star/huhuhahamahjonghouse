<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Member\Http\Requests\PointsRequest;
use App\Modules\Member\Http\Requests\RedeemRequest;
use App\Modules\Member\Http\Requests\RefundRequest;
use App\Modules\Member\Http\Requests\TopupRequest;
use App\Modules\Member\Services\MemberWallet;
use App\Modules\Member\Services\RewardService;
use App\Modules\Member\Services\WalletService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WalletController extends Controller
{
    public function __construct(private readonly WalletService $wallet) {}

    public function show(Request $request, MemberWallet $view): JsonResponse
    {
        /** @var Member $member */
        $member = $request->user('member');

        return ApiResponse::ok($view->make((int) $member->id));
    }

    public function redeemOwn(RedeemRequest $request, RewardService $rewards): JsonResponse
    {
        /** @var Member $member */
        $member = $request->user('member');

        return ApiResponse::ok($rewards->redeem((int) $member->id, (int) $request->validated('reward_id'), null));
    }

    public function topup(TopupRequest $request, Member $member): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return ApiResponse::ok($this->wallet->topup($member, (int) $request->validated('amount'), (string) $request->validated('method'), $staff), status: 201);
    }

    public function refund(RefundRequest $request, Member $member): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->wallet->refund($member, (int) $request->validated('amount'), (string) $request->validated('method'), trim((string) $request->validated('reason')), $staff);

        return ApiResponse::ok(['ok' => true]);
    }

    public function points(PointsRequest $request, Member $member): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->wallet->adjustPoints($member, (int) $request->validated('points'), trim((string) $request->validated('note')), $staff);

        return ApiResponse::ok(['ok' => true]);
    }
}
