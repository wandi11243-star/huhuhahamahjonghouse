<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Venue\Http\Requests\SettingsRequest;
use App\Modules\Venue\Services\SettingsEditor;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class SettingsController extends Controller
{
    public function show(SettingsService $settings): JsonResponse
    {
        return ApiResponse::ok($settings->all());
    }

    public function update(SettingsRequest $request, SettingsEditor $editor): JsonResponse
    {
        $request->validated();

        return ApiResponse::ok($editor->update($request->all()));
    }

    public function audit(): JsonResponse
    {
        return ApiResponse::ok(DB::table('audit_log as a')->leftJoin('staff as st', 'st.id', '=', 'a.staff_id')
            ->orderByDesc('a.id')->limit(200)->get(['a.*', 'st.name as staff_name']));
    }
}
