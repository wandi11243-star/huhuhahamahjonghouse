<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CallRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:32'],
            'kind' => ['required', 'string', 'in:staf,tagihan'],
            'note' => ['nullable', 'string', 'max:80'],
        ];
    }
}
