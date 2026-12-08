<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Requests;

use App\Auth\PinHasher;
use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class RegisterMemberRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['phone' => Phone::normalize($this->input('phone'))]);
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'nickname' => ['required', 'string', 'min:2', 'max:16'],
            'phone' => ['required', 'string'],
            'pin' => ['required'],
            'agreed' => ['accepted'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.*' => 'Isi nama lengkap.',
            'nickname.*' => 'Nama panggilan 2 sampai 16 huruf.',
            'phone.*' => 'Nomor HP tidak valid.',
            'pin.*' => 'PIN harus 6 angka.',
            'agreed.*' => 'Setujui aturan rumah untuk mendaftar.',
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $validator->errors()->has('phone') && ! Phone::isValid((string) $this->input('phone'))) {
                    $validator->errors()->add('phone', 'Nomor HP tidak valid.');
                }
                if (! $validator->errors()->has('pin') && ! PinHasher::isValid(is_scalar($this->input('pin')) ? (string) $this->input('pin') : null)) {
                    $validator->errors()->add('pin', 'PIN harus 6 angka.');
                }
            },
        ];
    }
}
