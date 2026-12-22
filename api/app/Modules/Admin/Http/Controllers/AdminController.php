<?php

declare(strict_types=1);

namespace App\Modules\Admin\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Admin\Http\Requests\BlockRequest;
use App\Modules\Admin\Http\Requests\BuiltinRoleRequest;
use App\Modules\Admin\Http\Requests\PinResetRequest;
use App\Modules\Admin\Http\Requests\PricingRequest;
use App\Modules\Admin\Http\Requests\StaffRequest;
use App\Modules\Admin\Http\Requests\StaffRoleRequest;
use App\Modules\Admin\Services\Dashboard;
use App\Modules\Admin\Services\MemberAdmin;
use App\Modules\Admin\Services\PricingAdmin;
use App\Modules\Admin\Services\StaffAdmin;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/**
 * Pengurusan: akun staf, akun member (NFC, PIN, blokir), harga, beranda pemilik.
 */
class AdminController extends Controller
{
    public function __construct(
        private readonly StaffAdmin $staff,
        private readonly MemberAdmin $members,
        private readonly PricingAdmin $pricing,
        private readonly Dashboard $dashboard,
    ) {}

    /**
     * Kasir hanya perlu nama dan peran (untuk persetujuan supervisor); data login hanya untuk pemilik.
     */
    public function staffList(Request $request): JsonResponse
    {
        $staff = $this->staff->list();
        if ($this->me($request)->role !== 'owner') {
            $staff = array_map(fn (array $s): array => Arr::except($s, ['username', 'has_password']), $staff);
        }

        return ApiResponse::ok($staff);
    }

    public function staffSave(StaffRequest $request): JsonResponse
    {
        $this->staff->save($request->validated(), $this->me($request)->id);

        return ApiResponse::ok(['saved' => true]);
    }

    public function roles(): JsonResponse
    {
        return ApiResponse::ok($this->staff->roles());
    }

    public function roleSave(StaffRoleRequest $request): JsonResponse
    {
        /** @var array{id?: int|null, name: string, base: string, perms: array<array-key, mixed>} $data */
        $data = $request->validated();

        return ApiResponse::ok(['id' => $this->staff->saveRole($data, $this->me($request)->id)]);
    }

    public function builtinRoleSave(BuiltinRoleRequest $request): JsonResponse
    {
        $this->staff->saveBuiltin((string) $request->validated('role'), (array) $request->validated('perms'), $this->me($request)->id);

        return ApiResponse::ok(['saved' => true]);
    }

    public function roleDelete(Request $request, int $role): JsonResponse
    {
        $this->staff->deleteRole($role, $this->me($request)->id);

        return ApiResponse::ok(['deleted' => true]);
    }

    public function assignTag(Request $request, int $member): JsonResponse
    {
        return ApiResponse::ok(['code' => $this->members->assignTag($member, $this->me($request)->id)]);
    }

    public function removeTag(Request $request, int $member): JsonResponse
    {
        $this->members->removeTag($member, $this->me($request)->id);

        return ApiResponse::ok(['removed' => true]);
    }

    public function resetPin(PinResetRequest $request, int $member): JsonResponse
    {
        $this->members->resetPin($member, (string) $request->validated('pin'), $this->me($request)->id);

        return ApiResponse::ok(['saved' => true]);
    }

    public function block(BlockRequest $request, int $member): JsonResponse
    {
        $this->members->block($member, (bool) $request->validated('blocked'), (string) $request->validated('reason', ''), $this->me($request)->id);

        return ApiResponse::ok(['saved' => true]);
    }

    public function pricing(): JsonResponse
    {
        return ApiResponse::ok($this->pricing->get());
    }

    public function savePricing(PricingRequest $request): JsonResponse
    {
        $this->pricing->save($request->validated(), $this->me($request)->id);

        return ApiResponse::ok($this->pricing->get());
    }

    public function dashboard(Request $request): JsonResponse
    {
        $q = validator($request->query(), ['period' => ['nullable', 'string', 'regex:/\A(hari|kemarin|7|bulan|20\d{2}-(0[1-9]|1[0-2]))\z/']])->validate();

        return ApiResponse::ok($this->dashboard->make($q['period'] ?? 'hari', $this->me($request)));
    }

    public function badges(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->dashboard->badges($this->me($request)));
    }

    public function moneyChecks(Request $request): JsonResponse
    {
        $q = validator($request->query(), ['days' => ['nullable', 'integer', 'between:1,31']])->validate();

        return ApiResponse::ok($this->dashboard->moneyChecks((int) ($q['days'] ?? 1)));
    }

    private function me(Request $request): Staff
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return $staff;
    }
}
