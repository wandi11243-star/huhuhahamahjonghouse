<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Pos\Http\Requests\AddItemRequest;
use App\Modules\Pos\Http\Requests\BillLabelRequest;
use App\Modules\Pos\Http\Requests\BillMemberRequest;
use App\Modules\Pos\Http\Requests\CustomItemRequest;
use App\Modules\Pos\Http\Requests\DiscountRequest;
use App\Modules\Pos\Http\Requests\NewOrderRequest;
use App\Modules\Pos\Http\Requests\OpenBillRequest;
use App\Modules\Pos\Http\Requests\QtyRequest;
use App\Modules\Pos\Http\Requests\SplitBillRequest;
use App\Modules\Pos\Services\BillService;
use App\Modules\Pos\Services\BillViewBuilder;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class BillController extends Controller
{
    public function __construct(private readonly BillService $bills, private readonly BillViewBuilder $view) {}

    public function create(OpenBillRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $id = $this->bills->create((string) $request->validated('label', ''), $request->validated('member_id'), $staff);

        return ApiResponse::ok(['bill_id' => $id], status: 201);
    }

    public function order(NewOrderRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $made = $this->bills->createOrder(trim((string) $request->validated('name')), (string) $request->validated('type'), array_values($request->validated('items')), $staff);

        return ApiResponse::ok($made, status: 201);
    }

    public function show(int $bill): JsonResponse
    {
        return ApiResponse::ok($this->view->make($bill));
    }

    public function member(BillMemberRequest $request, int $bill): JsonResponse
    {
        $this->bills->setMember($bill, $request->validated('member_id'));

        return ApiResponse::ok($this->view->make($bill));
    }

    public function label(BillLabelRequest $request, int $bill): JsonResponse
    {
        $this->bills->setLabel($bill, $request->validated('label'), $request->validated('guest_name'));

        return ApiResponse::ok($this->view->make($bill));
    }

    public function split(SplitBillRequest $request, int $bill): JsonResponse
    {
        $this->bills->setSplit($bill, $request->validated('split'));

        return ApiResponse::ok(null);
    }

    public function addItem(AddItemRequest $request, int $bill): JsonResponse
    {
        $this->bills->addItem($bill, (int) $request->validated('product_id'), (int) $request->validated('qty', 1), $request->validated('note'), $request->validated('options'));

        return ApiResponse::ok($this->view->make($bill));
    }

    public function custom(CustomItemRequest $request, int $bill): JsonResponse
    {
        $this->bills->addCustom($bill, (string) $request->validated('name'), (int) $request->validated('price'), (int) $request->validated('qty', 1));

        return ApiResponse::ok($this->view->make($bill));
    }

    public function qty(QtyRequest $request, int $bill, int $item): JsonResponse
    {
        $this->bills->changeQty($bill, $item, (int) $request->validated('delta'));

        return ApiResponse::ok($this->view->make($bill));
    }

    public function discount(DiscountRequest $request, int $bill): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $percent = $request->validated('percent');
        $this->bills->discount(
            $bill,
            (int) $request->validated('amount', 0),
            $percent === null ? null : (float) $percent,
            $request->validated('label'),
            $request->validated('approval'),
            $staff,
        );

        return ApiResponse::ok($this->view->make($bill));
    }
}
