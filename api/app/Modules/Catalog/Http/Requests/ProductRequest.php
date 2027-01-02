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
            // Layar mengirim balik seluruh baris produk. Produk titipan memakai 'tetangga'; nilai akhirnya ditentukan CatalogService.
            'station' => ['nullable', 'string', 'in:bar,dapur,tetangga'],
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
        return [
            'name.*' => 'Isi nama produk, 2 sampai 100 huruf.', 'price.*' => 'Isi harga jual, minimal Rp1.', 'photo.*' => 'Foto harus gambar PNG, JPG, atau WebP.',
            'category.*' => 'Nama kategori paling panjang 60 huruf.', 'cost.*' => 'HPP harus angka, minimal 0.', 'low_stock.*' => 'Batas stok tipis harus angka, minimal 0.',
            'description.*' => 'Keterangan paling panjang 500 huruf.', 'station.*' => 'Pilih tempat membuat: bar atau dapur.', 'options.*' => 'Pilihan menu paling banyak 20 kelompok.',
            'partner_id.*' => 'Pilih tetangga dari daftar.', 'sort.*' => 'Urutan harus angka 0 sampai 10000.',
        ];
    }
}
