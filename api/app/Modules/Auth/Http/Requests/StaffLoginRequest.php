<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Requests;

use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;

class StaffLoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->filled('phone')) {
            $this->merge(['phone' => Phone::normalize($this->input('phone'))]);
        }
    }

    /**
     * Masuk dengan memilih nama (id) atau dengan nomor HP.
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'integer', 'required_without:phone'],
            'phone' => ['nullable', 'string', 'max:32', 'required_without:id'],
            'pin' => ['required', 'string'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'id.*' => 'Pilih nama staf.',
            'phone.*' => 'Isi nomor HP.',
            'pin.*' => 'Isi PIN.',
        ];
    }
}
