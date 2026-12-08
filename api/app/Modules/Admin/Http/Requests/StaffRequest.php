<?php

declare(strict_types=1);

namespace App\Modules\Admin\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StaffRequest extends FormRequest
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
            'id' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'min:2', 'max:80'],
            'role' => ['nullable', 'string', 'in:owner,kasir,floor'],
            'pin' => ['nullable', 'string', 'max:6'],
            'active' => ['nullable', 'boolean'],
            'phone' => ['nullable', 'string', 'max:32'],
            'supervisor' => ['nullable', 'boolean'],
        ];
    }
}
