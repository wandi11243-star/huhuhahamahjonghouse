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
            'actual' => ['required', 'array:tunai,qris,transfer,edc'],
            'actual.tunai' => ['nullable', 'integer', 'min:0', 'max:1000000000000'],
            'actual.qris' => ['nullable', 'integer', 'min:0', 'max:1000000000000'],
            'actual.transfer' => ['nullable', 'integer', 'min:0', 'max:1000000000000'],
            'actual.edc' => ['nullable', 'integer', 'min:0', 'max:1000000000000'],
            'note' => ['nullable', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['actual' => 'Isi kolom Actual.', 'actual.*' => 'Angka Actual tidak valid.', 'day.*' => 'Tanggal tidak valid.'];
    }
}
