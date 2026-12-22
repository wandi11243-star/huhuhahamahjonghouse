<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PhotoRequest extends FormRequest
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
        return ['photo' => ['required', 'string', 'max:2700000']];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['photo.required' => 'Pilih foto dulu.', 'photo.*' => 'Fotonya terlalu besar.'];
    }
}
