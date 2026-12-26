<?php

declare(strict_types=1);

namespace App\Modules\Admin\Http\Requests;

use App\Models\Staff;
use Illuminate\Foundation\Http\FormRequest;

class StaffRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('username'))) {
            $this->merge(['username' => mb_strtolower(trim($this->input('username')))]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'min:2', 'max:80'],
            'role' => ['nullable', 'string', 'in:owner,kasir,floor'],
            'role_id' => ['nullable', 'integer', 'min:1'],
            'username' => ['nullable', 'string', 'regex:'.Staff::USERNAME_PATTERN],
            'password' => ['nullable', 'string', 'min:'.Staff::PASSWORD_MIN, 'max:100'],
            'pin' => ['nullable', 'string', 'max:6'],
            'active' => ['nullable', 'boolean'],
            'phone' => ['nullable', 'string', 'max:32'],
            'supervisor' => ['nullable', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'username.*' => 'Username 3 sampai 30 huruf kecil atau angka, tanpa spasi.',
            'password.*' => 'Password minimal '.Staff::PASSWORD_MIN.' karakter.',
        ];
    }
}
