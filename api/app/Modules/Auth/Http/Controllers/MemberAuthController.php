<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Controllers;

use App\Auth\AuthSessions;
use App\Auth\PinGate;
use App\Auth\PinHasher;
use App\Exceptions\DomainFail;
use App\Http\Controllers\Controller;
use App\Models\Member;
use App\Models\NfcTag;
use App\Modules\Auth\Http\Requests\AvatarRequest;
use App\Modules\Auth\Http\Requests\MemberLoginRequest;
use App\Modules\Auth\Http\Requests\PhotoRequest;
use App\Modules\Auth\Http\Requests\RegisterMemberRequest;
use App\Modules\Auth\Http\Requests\TagLoginRequest;
use App\Modules\Auth\Http\Resources\MemberResource;
use App\Modules\Member\Services\MemberRegistrar;
use App\Support\ApiResponse;
use App\Support\MemberPhoto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MemberAuthController extends Controller
{
    public function __construct(
        private readonly AuthSessions $sessions,
        private readonly PinGate $pinGate,
        private readonly PinHasher $hasher,
    ) {}

    public function register(RegisterMemberRequest $request, MemberRegistrar $registrar): JsonResponse
    {
        $data = $request->validated();
        $member = $registrar->register([
            'name' => trim($data['name']),
            'nickname' => trim($data['nickname']),
            'phone' => $data['phone'],
            'pin' => (string) $data['pin'],
        ]);
        $this->sessions->login($request, 'member', $member);

        return ApiResponse::ok(MemberResource::make($member)->resolve(), status: 201);
    }

    public function login(MemberLoginRequest $request): JsonResponse
    {
        $pin = (string) $request->validated('pin');
        $member = Member::query()->where('phone', $request->validated('phone'))->first();

        if ($member === null) {
            $this->hasher->burn($pin);
            throw new DomainFail('Nomor HP atau PIN salah.', 401, 'pin_salah');
        }

        $this->pinGate->verify($member, $pin, 'Nomor HP atau PIN salah.');

        return $this->enter($request, $member);
    }

    /**
     * Masuk lewat gantungan NFC: kode gantungan hanya menunjuk akun, PIN tetap diminta.
     */
    public function loginTag(TagLoginRequest $request): JsonResponse
    {
        $tag = NfcTag::query()->find((string) $request->validated('code'));
        $member = $tag === null ? null : Member::query()->find($tag->member_id);

        if ($member === null) {
            $this->hasher->burn((string) $request->validated('pin'));
            throw DomainFail::notFound('Gantungan ini belum terhubung ke member. Minta kasir menghubungkan.');
        }

        $this->pinGate->verify($member, (string) $request->validated('pin'), 'PIN salah.');

        return $this->enter($request, $member);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->sessions->logout($request, 'member');

        return ApiResponse::ok(['ok' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        return ApiResponse::ok(MemberResource::make($request->user('member'))->resolve());
    }

    public function avatar(AvatarRequest $request, MemberPhoto $photos): JsonResponse
    {
        /** @var Member $member */
        $member = $request->user('member');
        $photos->change($member, (string) $request->validated('avatar'));

        return ApiResponse::ok(MemberResource::make($member)->resolve());
    }

    public function photo(PhotoRequest $request, MemberPhoto $photos): JsonResponse
    {
        /** @var Member $member */
        $member = $request->user('member');
        $photos->save($member, (string) $request->validated('photo'));

        return ApiResponse::ok(MemberResource::make($member)->resolve());
    }

    private function enter(Request $request, Member $member): JsonResponse
    {
        if ($member->blocked) {
            throw new DomainFail('Akun ini dinonaktifkan. Hubungi kasir.', 403, 'diblokir');
        }
        $this->sessions->login($request, 'member', $member);

        return ApiResponse::ok(MemberResource::make($member)->resolve());
    }
}
