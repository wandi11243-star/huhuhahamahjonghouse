<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Requests;

use App\Auth\PinHasher;
use App\Models\Staff;
use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StaffSetupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('username'))) {
            $this->merge(['username' => mb_strtolower(trim($this->input('username')))]);
        }
        if ($this->filled('phone')) {
            $this->merge(['phone' => Phone::normalize($this->input('phone'))]);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'username' => ['required', 'string', 'regex:'.Staff::USERNAME_PATTERN],
            'password' => ['required', 'string', 'min:'.Staff::PASSWORD_MIN, 'max:100'],
            'pin' => ['required'],
            'phone' => ['nullable', 'string', 'max:32'],
            'setup_key' => ['nullable', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.*' => 'Isi nama pemilik.',
            'username.*' => 'Username 3 sampai 30 huruf kecil atau angka, tanpa spasi.',
            'password.*' => 'Password minimal '.Staff::PASSWORD_MIN.' karakter.',
            'pin.*' => 'PIN harus 6 angka.',
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $validator->errors()->has('pin') && ! PinHasher::isValid(is_scalar($this->input('pin')) ? (string) $this->input('pin') : null)) {
                    $validator->errors()->add('pin', 'PIN harus 6 angka.');
                }
            },
        ];
    }
}
