<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PurchaseRequest extends FormRequest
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
            'product_id' => ['required', 'integer'],
            'qty' => ['required', 'integer', 'min:1', 'max:100000'],
            'total' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'method' => ['nullable', 'string', 'in:tunai,bank'],
            'supplier' => ['nullable', 'string', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['qty.*' => 'Isi jumlah porsi yang masuk.', 'total.*' => 'Isi total harga beli.'];
    }
}
