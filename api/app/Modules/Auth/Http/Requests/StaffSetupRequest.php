<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Requests;

use App\Auth\PinHasher;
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
