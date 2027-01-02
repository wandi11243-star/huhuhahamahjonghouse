<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class OrderRemoveRequest extends FormRequest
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
            'ids' => ['required', 'array', 'min:1', 'max:50'],
            'ids.*' => ['integer', 'distinct'],
            'reason' => ['required', 'string', 'min:3', 'max:200'],
            'method' => ['nullable', 'string', 'in:tunai,transfer,deposit'],
            'approval' => ['nullable', 'array'],
            'approval.staff_id' => ['nullable', 'integer'],
            'approval.pin' => ['nullable', 'string', 'max:20'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'ids.*' => 'Pilih pesanan.',
            'reason.*' => 'Tulis alasannya, minimal 3 huruf.',
            'method.*' => 'Pilih cara mengembalikan uang.',
        ];
    }
}
