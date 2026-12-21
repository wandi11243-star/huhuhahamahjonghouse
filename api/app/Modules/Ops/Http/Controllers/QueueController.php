<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Ops\Http\Requests\QueueRequest;
use App\Modules\Ops\Http\Requests\QueueStatusRequest;
use App\Modules\Ops\Services\PublicBoard;
use App\Modules\Ops\Services\QueueService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueController extends Controller
{
    public function __construct(private readonly QueueService $queue, private readonly PublicBoard $public) {}

    public function index(): JsonResponse
    {
        return ApiResponse::ok($this->queue->board());
    }

    public function store(QueueRequest $request): JsonResponse
    {
        $this->queue->add($request->validated());

        return ApiResponse::ok(['saved' => true]);
    }

    public function status(QueueStatusRequest $request, int $entry): JsonResponse
    {
        $this->queue->setStatus($entry, (string) $request->validated('status'), isset($request->validated()['table_id']) ? (int) $request->validated('table_id') : null);

        return ApiResponse::ok(['saved' => true]);
    }

    public function publicQueue(): JsonResponse
    {
        return ApiResponse::ok($this->queue->publicBoard());
    }

    public function home(): JsonResponse
    {
        return ApiResponse::ok($this->public->home());
    }

    public function venue(): JsonResponse
    {
        return ApiResponse::ok($this->public->venue());
    }

    public function tv(): JsonResponse
    {
        return ApiResponse::ok($this->public->tv());
    }

    public function player(Request $request, string $nickname): JsonResponse
    {
        $query = $request->validate(['page' => ['sometimes', 'integer', 'between:1,1000000']]);

        return ApiResponse::ok($this->public->player($nickname, (int) ($query['page'] ?? 1)));
    }

    public function tag(string $code): JsonResponse
    {
        return ApiResponse::ok($this->public->tag($code));
    }
}
