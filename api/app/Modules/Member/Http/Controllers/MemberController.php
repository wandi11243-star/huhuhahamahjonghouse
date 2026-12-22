<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Controllers;

use App\Enums\Avatar;
use App\Http\Controllers\Controller;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Auth\Http\Requests\RegisterMemberRequest;
use App\Modules\Member\Http\Requests\BuyHoursRequest;
use App\Modules\Member\Http\Requests\GrantVoucherRequest;
use App\Modules\Member\Http\Requests\RedeemRequest;
use App\Modules\Member\Services\HourPackService;
use App\Modules\Member\Services\MemberDirectory;
use App\Modules\Member\Services\MemberRegistrar;
use App\Modules\Member\Services\RewardService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\MemberPhoto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MemberController extends Controller
{
    public function __construct(
        private readonly MemberDirectory $directory,
        private readonly RewardService $rewards,
        private readonly HourPackService $packs,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->directory->search(trim((string) $request->query('q', '')), (string) $request->query('sort', '')));
    }

    public function lookup(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->directory->lookup((string) $request->query('code', '')));
    }

    public function show(int $member): JsonResponse
    {
        return ApiResponse::ok($this->directory->detail($member));
    }

    public function store(RegisterMemberRequest $request, MemberRegistrar $registrar, AuditLogger $audit): JsonResponse
    {
        $data = $request->validated();
        $created = $registrar->register([
            'name' => trim((string) $data['name']), 'nickname' => trim((string) $data['nickname']), 'phone' => (string) $data['phone'], 'pin' => (string) $data['pin'],
        ]);
        $audit->record('daftar_member_kasir', $created->id);

        return ApiResponse::ok(['id' => $created->id], status: 201);
    }

    public function buyHours(BuyHoursRequest $request, int $member): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return ApiResponse::ok($this->packs->buy($member, (int) $request->validated('pack_id'), (string) $request->validated('method'), $staff), status: 201);
    }

    /** Hapus foto profil member: avatarnya kembali ke ubin bawaan. */
    public function removePhoto(int $member, MemberPhoto $photos, AuditLogger $audit): JsonResponse
    {
        $photos->change(Member::query()->findOrFail($member), Avatar::Chun->value);
        $audit->record('hapus_foto_member', $member);

        return ApiResponse::ok(['ok' => true]);
    }

    public function redeem(RedeemRequest $request, int $member): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return ApiResponse::ok($this->rewards->redeem($member, (int) $request->validated('reward_id'), $staff));
    }

    public function voucher(GrantVoucherRequest $request, int $member): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $this->rewards->grant($member, $request->validated(), $staff);

        return ApiResponse::ok(['ok' => true], status: 201);
    }
}
