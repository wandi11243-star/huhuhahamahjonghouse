<?php

declare(strict_types=1);

namespace App\Modules\Admin\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StaffRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'integer', 'min:1'],
            'name' => ['required', 'string', 'min:2', 'max:40'],
            'base' => ['required', 'string', 'in:kasir,floor'],
            'perms' => ['present', 'array'],
            'perms.*' => ['integer', 'min:0', 'max:2'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.*' => 'Nama peran 2 sampai 40 huruf.',
            'perms.*' => 'Izin menu tidak dikenal.',
        ];
    }
}
