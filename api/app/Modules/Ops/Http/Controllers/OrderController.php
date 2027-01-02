<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Ops\Http\Requests\CallRequest;
use App\Modules\Ops\Http\Requests\GuestOrderRequest;
use App\Modules\Ops\Http\Requests\OrderConfirmRequest;
use App\Modules\Ops\Http\Requests\OrderRemoveRequest;
use App\Modules\Ops\Http\Requests\OrderSentRequest;
use App\Modules\Ops\Http\Requests\OrderStatusRequest;
use App\Modules\Ops\Http\Requests\VendorOrdersRequest;
use App\Modules\Ops\Services\GuestService;
use App\Modules\Ops\Services\OrderBoard;
use App\Modules\Ops\Services\OrderRemoval;
use App\Modules\Ops\Services\VendorOrders;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use App\Support\PageInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Pesanan: layar dapur/bar untuk staf dan layar HP untuk tamu di meja.
 */
class OrderController extends Controller
{
    public function __construct(private readonly OrderBoard $board, private readonly GuestService $guest) {}

    public function index(Request $request): JsonResponse
    {
        $q = validator($request->query(), ['station' => ['nullable', 'string', 'max:16'], 'scope' => ['nullable', 'in:aktif,selesai']])->validate();

        return ApiResponse::ok($this->board->list($q['station'] ?? null, $q['scope'] ?? 'aktif'));
    }

    public function status(OrderStatusRequest $request): JsonResponse
    {
        $this->board->setStatus(array_map('intval', $request->validated('ids')), (string) $request->validated('status'));

        return ApiResponse::ok(['saved' => true]);
    }

    public function confirm(OrderConfirmRequest $request): JsonResponse
    {
        $this->board->confirm(array_map('intval', $request->validated('ids')), (bool) $request->validated('accept'), (string) $request->validated('reason', ''));

        return ApiResponse::ok(['saved' => true]);
    }

    public function sent(OrderSentRequest $request, VendorOrders $vendors): JsonResponse
    {
        $vendors->markSent(array_map('intval', $request->validated('ids')), (bool) $request->validated('sent'), $this->staff($request)->id);

        return ApiResponse::ok(['saved' => true]);
    }

    public function remove(OrderRemoveRequest $request, OrderRemoval $removal): JsonResponse
    {
        $refund = $removal->remove(array_map('intval', $request->validated('ids')), trim((string) $request->validated('reason')),
            $request->validated('method'), $request->validated('approval'), $this->staff($request));

        return ApiResponse::ok(['refund' => $refund]);
    }

    public function vendorRecap(VendorOrdersRequest $request, VendorOrders $vendors, SettingsService $settings): JsonResponse
    {
        return ApiResponse::ok($vendors->recap($request->validated('day') ?? $settings->today()));
    }

    public function vendorOrders(VendorOrdersRequest $request, VendorOrders $vendors, SettingsService $settings): JsonResponse
    {
        $partner = $request->validated('partner');
        ['rows' => $rows, 'meta' => $meta] = $vendors->orders($request->validated('day') ?? $settings->today(), $partner === null ? null : (int) $partner,
            $request->validated('state'), PageInput::from($request));

        return ApiResponse::ok($rows, $meta);
    }

    private function staff(Request $request): Staff
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return $staff;
    }

    public function callDone(Request $request, int $call): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->guest->done($call, (int) $staff->id);

        return ApiResponse::ok(['done' => true]);
    }

    public function call(CallRequest $request): JsonResponse
    {
        $created = $this->guest->call((string) $request->validated('code'), (string) $request->validated('kind'), (string) $request->validated('note', ''));

        return ApiResponse::ok(['already' => ! $created]);
    }

    public function menu(): JsonResponse
    {
        return ApiResponse::ok($this->guest->menu());
    }

    public function order(GuestOrderRequest $request): JsonResponse
    {
        $this->guest->order((string) $request->validated('code'), array_values($request->validated('items')), trim((string) $request->validated('name', '')));

        return ApiResponse::ok(['ordered' => true]);
    }

    public function bill(string $code): JsonResponse
    {
        return ApiResponse::ok($this->guest->bill($code));
    }
}
