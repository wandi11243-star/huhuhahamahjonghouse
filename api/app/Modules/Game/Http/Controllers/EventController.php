<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Controllers;

use App\Auth\AuthSessions;
use App\Http\Controllers\Controller;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Game\Http\Requests\EventPlayerRequest;
use App\Modules\Game\Http\Requests\EventRequest;
use App\Modules\Game\Http\Requests\EventStatusRequest;
use App\Modules\Game\Services\EventService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EventController extends Controller
{
    public function __construct(private readonly EventService $events) {}

    public function publicList(): JsonResponse
    {
        return ApiResponse::ok($this->events->publicList());
    }

    public function publicShow(Request $request, AuthSessions $sessions, int $event): JsonResponse
    {
        $member = $sessions->current($request, 'member');

        return ApiResponse::ok($this->events->publicShow($event, $member instanceof Member && ! $member->blocked ? (int) $member->id : null));
    }

    public function signup(Request $request, int $event): JsonResponse
    {
        $this->events->signup($event, $this->memberId($request));

        return ApiResponse::ok(['signed_up' => true]);
    }

    public function cancel(Request $request, int $event): JsonResponse
    {
        $this->events->cancelSignup($event, $this->memberId($request));

        return ApiResponse::ok(['canceled' => true]);
    }

    public function index(): JsonResponse
    {
        return ApiResponse::ok($this->events->staffList());
    }

    public function show(int $event): JsonResponse
    {
        return ApiResponse::ok($this->events->staffShow($event));
    }

    public function save(EventRequest $request): JsonResponse
    {
        return ApiResponse::ok(['id' => $this->events->save($request->validated(), $this->staffId($request))]);
    }

    public function player(EventPlayerRequest $request, int $event): JsonResponse
    {
        return ApiResponse::ok($this->events->setPlayer($event, (int) $request->validated('member_id'), (string) ($request->validated('status') ?? 'daftar')));
    }

    public function status(EventStatusRequest $request, int $event): JsonResponse
    {
        return ApiResponse::ok($this->events->setStatus($event, (string) $request->validated('status'), $this->staffId($request)));
    }

    public function round(Request $request, int $event): JsonResponse
    {
        return ApiResponse::ok($this->events->drawRound($event, $this->staffId($request)));
    }

    public function finishRound(Request $request, int $event): JsonResponse
    {
        return ApiResponse::ok($this->events->finishRound($event, $this->staffId($request)));
    }

    private function memberId(Request $request): int
    {
        /** @var Member $member */
        $member = $request->user('member');

        return (int) $member->id;
    }

    private function staffId(Request $request): int
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return (int) $staff->id;
    }
}
