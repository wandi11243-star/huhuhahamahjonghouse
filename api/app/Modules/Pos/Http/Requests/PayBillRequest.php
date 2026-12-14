<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PayBillRequest extends FormRequest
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
            // Kosong hanya bila semuanya sudah dibayar duluan (dicek di PaymentService).
            'payments' => ['present', 'array', 'max:10'],
            'payments.*.method' => ['required', 'string', 'in:tunai,qris,transfer,edc,deposit,dp,jam'],
            'payments.*.amount' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'payments.*.member_id' => ['nullable', 'integer'],
            'payments.*.payer_name' => ['nullable', 'string', 'max:64'],
            'payments.*.minutes' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'payments.*.reservation_id' => ['nullable', 'integer'],
            'payments.*.pin' => ['nullable', 'string', 'max:20'],
            'payments.*.cash_received' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
        ];
    }
}
