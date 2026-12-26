<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AccountRequest extends FormRequest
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
        $code = $this->boolean('create')
            ? ['required', 'string', 'regex:/^\d-\d{3}$/', Rule::unique('accounts', 'code')]
            : ['required', 'string', 'max:8'];

        return [
            'create' => ['sometimes', 'boolean'],
            'code' => $code,
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'type' => ['required_if:create,true', 'nullable', Rule::in(['aset', 'kewajiban', 'modal', 'pendapatan', 'beban'])],
            'active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'code.regex' => 'Kode harus 1 angka, tanda strip, lalu 3 angka. Contoh: 1-300.',
            'code.unique' => 'Kode akun sudah dipakai. Pakai kode lain.',
            'name.*' => 'Isi nama akun.',
            'type.*' => 'Pilih jenis akun.',
        ];
    }
}
