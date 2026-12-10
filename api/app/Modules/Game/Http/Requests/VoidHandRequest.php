<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VoidHandRequest extends FormRequest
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
            'reason' => ['nullable', 'string', 'max:255'],
        ];
    }
}
