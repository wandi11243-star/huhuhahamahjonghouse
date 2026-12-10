<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CloseDayRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'day' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'cash_counted' => ['required', 'integer', 'min:0', 'max:1000000000000'],
            'qris_counted' => ['nullable', 'integer', 'min:0', 'max:1000000000000'],
            'note' => ['nullable', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['cash_counted.*' => 'Isi jumlah uang tunai di laci.', 'qris_counted.*' => 'Jumlah QRIS tidak valid.', 'day.*' => 'Tanggal tidak valid.'];
    }
}
