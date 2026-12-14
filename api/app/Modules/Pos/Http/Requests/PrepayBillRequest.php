<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PrepayBillRequest extends FormRequest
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
            'paid_before' => ['required', 'integer', 'min:0'],
            'payments' => ['required', 'array', 'min:1', 'max:5'],
            'payments.*.method' => ['required', 'string', 'in:tunai,qris,transfer,edc,deposit'],
            'payments.*.amount' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'payments.*.member_id' => ['nullable', 'integer', 'exists:members,id'],
            'payments.*.payer_name' => ['required', 'string', 'max:64'],
            'payments.*.pin' => ['nullable', 'string', 'max:20'],
            'payments.*.cash_received' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
        ];
    }
}
