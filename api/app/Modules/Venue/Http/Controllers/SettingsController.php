<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Controllers;

use App\Auth\Access;
use App\Exceptions\DomainFail;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Venue\Http\Requests\SettingsRequest;
use App\Modules\Venue\Services\SettingsEditor;
use App\Modules\Venue\Services\SettingsService;
use App\Modules\Venue\Services\VisionSetup;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SettingsController extends Controller
{
    public function show(SettingsService $settings): JsonResponse
    {
        return ApiResponse::ok($settings->all());
    }

    /** Pengaturan yang termasuk menu Aturan main. Peran yang hanya mengelola aturan main hanya boleh mengubah ini. */
    private const RULE_KEYS = ['game_ruleset', 'big_hand_faan', 'min_games_season', 'beginner_max', 'rules_off'];

    public function update(SettingsRequest $request, SettingsEditor $editor): JsonResponse
    {
        $request->validated();
        $input = $request->all();
        $staff = $request->user('staff');
        if ($staff instanceof Staff && Access::ownerLevel($staff, 'pengaturan') < Access::MANAGE) {
            if (array_diff(array_keys($input), self::RULE_KEYS) !== []) {
                throw DomainFail::forbidden('Peran Anda hanya bisa mengubah aturan main.');
            }
        }

        return ApiResponse::ok($editor->update($input));
    }

    public function vision(VisionSetup $setup): JsonResponse
    {
        return ApiResponse::ok($setup->status());
    }

    public function saveVision(Request $request, VisionSetup $setup): JsonResponse
    {
        $input = $request->validate(['key' => ['present', 'nullable', 'string', 'max:200', 'regex:/\A[\x21-\x7E]*\z/']], ['key.*' => 'Key tidak valid. Salin lagi dari NusaRouter.']);

        return ApiResponse::ok($setup->save((string) $input['key']));
    }

    public function audit(): JsonResponse
    {
        return ApiResponse::ok(DB::table('audit_log as a')->leftJoin('staff as st', 'st.id', '=', 'a.staff_id')
            ->orderByDesc('a.id')->limit(200)->get(['a.*', 'st.name as staff_name']));
    }
}
