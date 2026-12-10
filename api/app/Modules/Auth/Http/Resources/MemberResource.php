<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Resources;

use App\Models\Member;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Data member yang boleh dilihat pemiliknya sendiri. Tidak pernah memuat PIN atau data kunci akun.
 *
 * @mixin Member
 */
class MemberResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'nickname' => $this->nickname,
            'phone' => $this->phone,
            'avatar' => $this->avatar,
            'member_code' => $this->member_code,
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
