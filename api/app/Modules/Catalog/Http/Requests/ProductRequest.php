<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ProductRequest extends FormRequest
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
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'category' => ['nullable', 'string', 'max:60'],
            'price' => ['required', 'integer', 'min:1', 'max:100000000'],
            'cost' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'partner_id' => ['nullable', 'integer'],
            'low_stock' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'description' => ['nullable', 'string', 'max:500'],
            'station' => ['nullable', 'string', 'in:bar,dapur'],
            'options' => ['nullable', 'array', 'max:20'],
            'icon' => ['nullable', 'string', 'max:32'],
            'photo' => ['nullable', 'string', 'max:3000000', 'regex:/^(data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+\/=]+)?$/'],
            'sold_out' => ['nullable', 'boolean'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'active' => ['nullable', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['name.*' => 'Isi nama produk.', 'price.*' => 'Isi harga jual.', 'photo.*' => 'Foto harus gambar PNG, JPG, atau WebP.'];
    }
}
