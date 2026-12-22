<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Resources;

use App\Auth\Access;
use App\Models\Staff;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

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
            // Izin per menu. Peran bawaan: hanya menu yang diubah pemilik. null: pemilik, atau peran bawaan tanpa perubahan.
            'perms' => Access::perms($this->resource),
            'role_name' => $this->role_id === null ? null : DB::table('staff_roles')->where('id', $this->role_id)->value('name'),
        ];
    }
}
