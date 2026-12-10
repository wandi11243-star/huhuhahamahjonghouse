<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CategoriesRequest extends FormRequest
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
            'list' => ['required', 'array', 'max:100'],
            'list.*.name' => ['required', 'string', 'min:1', 'max:60'],
            'list.*.active' => ['nullable', 'boolean'],
        ];
    }
}
