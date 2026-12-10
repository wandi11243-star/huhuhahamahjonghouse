<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SetupRequest extends FormRequest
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
            'code' => ['nullable', 'string', 'max:32'],
            'first_dealer' => ['nullable', 'integer', 'between:0,3'],
            'ruleset' => ['nullable', 'string', 'max:32'],
        ];
    }
}
