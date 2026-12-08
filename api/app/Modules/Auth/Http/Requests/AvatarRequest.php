<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Requests;

use App\Enums\Avatar;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AvatarRequest extends FormRequest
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
        return ['avatar' => ['required', Rule::enum(Avatar::class)]];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['avatar.*' => 'Pilih tile yang tersedia.'];
    }
}
