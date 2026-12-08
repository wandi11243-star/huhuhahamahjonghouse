<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RefundRequest extends FormRequest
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
            'amount' => ['required', 'integer', 'min:1', 'max:100000000'],
            'method' => ['required', Rule::in(['tunai', 'bank'])],
            'reason' => ['required', 'string', 'min:3', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['amount.*' => 'Isi nominal pengembalian.', 'method.*' => 'Pilih tunai atau bank.', 'reason.*' => 'Isi alasan pengembalian dana.'];
    }
}
