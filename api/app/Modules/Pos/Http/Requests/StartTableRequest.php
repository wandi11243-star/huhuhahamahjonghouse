<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StartTableRequest extends FormRequest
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
            'label' => ['nullable', 'string', 'max:40'],
            'member_id' => ['nullable', 'integer', 'exists:members,id'],
            'reservation_id' => ['nullable', 'integer'],
            'mode' => ['nullable', Rule::in(['terbuka', 'jam', 'paket'])],
            'minutes' => ['nullable', 'integer', 'min:1', 'max:720'],
            'package_id' => ['nullable', 'integer'],
            'guest_name' => ['nullable', 'string', 'max:40'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'member_id.*' => 'Member tidak ditemukan.',
            'minutes.*' => 'Pilih lama main.',
        ];
    }
}
