<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PointsRequest extends FormRequest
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
            'points' => ['required', 'integer', 'not_in:0', 'between:-100000,100000'],
            'note' => ['required', 'string', 'min:3', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['points.*' => 'Isi jumlah poin.', 'note.*' => 'Isi alasan koreksi.'];
    }
}
