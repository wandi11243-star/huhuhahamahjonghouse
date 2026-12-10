<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class TableAdminRequest extends FormRequest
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
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'type_id' => ['required', 'integer', 'exists:table_types,id'],
            'active' => ['sometimes', 'boolean'],
            'sort' => ['nullable', 'integer'],
            'pos_x' => ['nullable', 'integer'],
            'pos_y' => ['nullable', 'integer'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.*' => 'Isi nama meja.',
            'type_id.*' => 'Pilih jenis meja.',
        ];
    }
}
