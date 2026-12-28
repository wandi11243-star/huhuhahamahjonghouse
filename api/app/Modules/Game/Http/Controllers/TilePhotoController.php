<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Game\Http\Requests\TilePhotoRequest;
use App\Modules\Game\Services\TileReader;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class TilePhotoController extends Controller
{
    public function __construct(private readonly TileReader $reader) {}

    public function member(TilePhotoRequest $request): JsonResponse
    {
        return $this->read($request, 'member');
    }

    public function staff(TilePhotoRequest $request): JsonResponse
    {
        return $this->read($request, 'staff');
    }

    private function read(TilePhotoRequest $request, string $guard): JsonResponse
    {
        return ApiResponse::ok($this->reader->read((string) $request->validated('photo'), $guard.$request->user($guard)?->getAuthIdentifier()));
    }
}
