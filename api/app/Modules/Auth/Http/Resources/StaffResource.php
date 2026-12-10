<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Resources;

use App\Models\Staff;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Ringkasan staf yang sedang masuk. Tidak pernah memuat PIN atau data kunci akun.
 *
 * @mixin Staff
 */
class StaffResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'role' => $this->role,
            'supervisor' => $this->supervisor,
        ];
    }
}
