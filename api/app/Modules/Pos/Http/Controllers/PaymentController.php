<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Controllers;

use App\Exceptions\DomainFail;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Pos\Http\Requests\CancelPrepayRequest;
use App\Modules\Pos\Http\Requests\PayBillRequest;
use App\Modules\Pos\Http\Requests\PrepayBillRequest;
use App\Modules\Pos\Http\Requests\RemoveAdjustmentRequest;
use App\Modules\Pos\Http\Requests\RewardRequest;
use App\Modules\Pos\Http\Requests\VoidBillRequest;
use App\Modules\Pos\Http\Requests\VoucherRequest;
use App\Modules\Pos\Services\BillAdjustments;
use App\Modules\Pos\Services\BillViewBuilder;
use App\Modules\Pos\Services\PaymentService;
use App\Modules\Pos\Services\VoidService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentController extends Controller
{
    public function __construct(
        private readonly PaymentService $payments,
        private readonly VoidService $voids,
        private readonly BillAdjustments $adjustments,
        private readonly BillViewBuilder $view,
    ) {}

    public function pay(PayBillRequest $request, int $bill): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->payments->pay($bill, array_values($request->validated('payments')), $staff);

        return ApiResponse::ok($this->view->make($bill));
    }

    public function prepay(PrepayBillRequest $request, int $bill): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->payments->prepay($bill, array_values($request->validated('payments')), (int) $request->validated('paid_before'), $staff);

        return ApiResponse::ok($this->view->make($bill));
    }

    public function cancelPrepay(CancelPrepayRequest $request, int $bill, int $payment): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->payments->cancelPrepay($bill, $payment, $request->validated('approval'), $staff);

        return ApiResponse::ok($this->view->make($bill));
    }

    public function void(VoidBillRequest $request, int $bill): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->voids->void($bill, (string) $request->validated('reason'), $request->validated('approval'), $staff);

        return ApiResponse::ok($this->view->make($bill));
    }

    public function reward(RewardRequest $request, int $bill): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->adjustments->redeemReward($bill, (int) $request->validated('reward_id'), $staff);

        return ApiResponse::ok($this->view->make($bill));
    }

    public function voucher(VoucherRequest $request, int $bill): JsonResponse
    {
        $this->adjustments->applyVoucher($bill, (string) $request->validated('code'));

        return ApiResponse::ok($this->view->make($bill));
    }

    public function removeAdjustment(RemoveAdjustmentRequest $request, int $bill, int $adjustment): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->adjustments->remove($bill, $adjustment, $request->validated('approval'), $staff);

        return ApiResponse::ok($this->view->make($bill));
    }

    public function history(Request $request, SettingsService $settings): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $today = $settings->today();
        $day = (string) $request->query('day', $today);
        validator(['day' => $day], ['day' => ['date_format:Y-m-d']])->validate();
        if ($staff->role !== 'owner' && $day !== $today) {
            throw DomainFail::forbidden('Kasir hanya bisa melihat tagihan hari ini.');
        }

        $rows = DB::table('bills as b')
            ->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')
            ->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')
            ->leftJoin('members as m', 'm.id', '=', 'b.member_id')
            ->leftJoin('staff as st', 'st.id', '=', 'b.staff_id')
            ->where('b.status', '!=', 'open')->where('b.business_day', $day)
            ->orderByDesc('b.paid_at')->orderByDesc('b.id')
            ->get(['b.id', 'b.status', 'b.total', 'b.method', 'b.paid_at', 'b.void_reason', DB::raw('COALESCE(t.name, b.label) AS place'), 'm.nickname AS member', 'st.name AS staff']);

        return ApiResponse::ok($rows);
    }
}
