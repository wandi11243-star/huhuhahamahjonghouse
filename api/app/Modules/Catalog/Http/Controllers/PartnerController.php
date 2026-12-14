<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Catalog\Http\Requests\PartnerRequest;
use App\Modules\Catalog\Http\Requests\SettleRequest;
use App\Modules\Catalog\Services\PartnerService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class PartnerController extends Controller
{
    public function __construct(private readonly PartnerService $partners) {}

    public function index(): JsonResponse
    {
        return ApiResponse::ok($this->partners->overview());
    }

    public function save(PartnerRequest $request): JsonResponse
    {
        $this->partners->save($request->validated());

        return ApiResponse::ok(['saved' => true]);
    }

    public function settle(SettleRequest $request, int $partner): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->partners->settle($partner, (string) ($request->validated('method') ?? 'tunai'), $staff);

        return ApiResponse::ok($this->partners->overview());
    }
}
