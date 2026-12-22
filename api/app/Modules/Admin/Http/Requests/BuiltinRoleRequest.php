<?php

declare(strict_types=1);

namespace App\Modules\Admin\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BuiltinRoleRequest extends FormRequest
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
            'role' => ['required', 'string', 'in:kasir,floor'],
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
            'role.*' => 'Hanya peran Kasir dan Staf lantai yang bisa diatur.',
            'perms.*' => 'Izin menu tidak dikenal.',
        ];
    }
}
