<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ManualJournalRequest extends FormRequest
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
            'memo' => ['required', 'string', 'min:3', 'max:200'],
            'lines' => ['required', 'array', 'min:2', 'max:30'],
            'lines.*.account' => ['required', 'string', 'max:8'],
            'lines.*.debit' => ['required', 'integer', 'min:0', 'max:1000000000000'],
            'lines.*.credit' => ['required', 'integer', 'min:0', 'max:1000000000000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['memo.*' => 'Isi keterangan jurnal.', 'lines.*' => 'Jurnal butuh minimal dua baris dengan angka yang benar.'];
    }
}
