<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Ops\Http\Requests\CallRequest;
use App\Modules\Ops\Http\Requests\GuestOrderRequest;
use App\Modules\Ops\Http\Requests\OrderConfirmRequest;
use App\Modules\Ops\Http\Requests\OrderStatusRequest;
use App\Modules\Ops\Services\GuestService;
use App\Modules\Ops\Services\OrderBoard;
use App\Support\ApiResponse;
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
