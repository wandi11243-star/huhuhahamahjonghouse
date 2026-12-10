<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class QueueRequest extends FormRequest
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
            'name' => ['required', 'string', 'min:2', 'max:60'],
            'phone' => ['nullable', 'string', 'max:32'],
            'pax' => ['nullable', 'integer', 'between:1,30'],
            'type_id' => ['nullable', 'integer', Rule::exists('table_types', 'id')],
            'note' => ['nullable', 'string', 'max:255'],
        ];
    }
}
