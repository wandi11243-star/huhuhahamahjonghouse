<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class HandHistoryRequest extends FormRequest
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
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'table' => ['nullable', 'integer'],
            'member' => ['nullable', 'integer'],
            'status' => ['nullable', 'in:final,tunda,batal'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['from.*' => 'Tanggal tidak valid.', 'to.*' => 'Tanggal tidak valid.', 'table.*' => 'Meja tidak valid.', 'member.*' => 'Pemain tidak valid.', 'status.*' => 'Status tidak valid.'];
    }
}
