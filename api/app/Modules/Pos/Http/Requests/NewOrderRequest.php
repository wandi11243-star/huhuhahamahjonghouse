<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class NewOrderRequest extends FormRequest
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
            'name' => ['required', 'string', 'min:2', 'max:40'],
            'type' => ['required', 'string', 'in:sini,bawa'],
            'items' => ['required', 'array', 'min:1', 'max:40'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.qty' => ['required', 'integer', 'between:1,99'],
            'items.*.note' => ['nullable', 'string', 'max:80'],
            'items.*.options' => ['nullable', 'array'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.*' => 'Isi nama atau tempat duduknya, 2 sampai 40 huruf.',
            'type.*' => 'Pilih makan di sini atau bawa pulang.',
            'items.required' => 'Pilih menunya dulu.',
            'items.*' => 'Pilih menunya dulu.',
            'items.*.qty.*' => 'Jumlah 1 sampai 99.',
            'items.*.note.*' => 'Catatan paling panjang 80 huruf.',
        ];
    }
}
