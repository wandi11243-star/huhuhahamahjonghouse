<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class GuestRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:32'],
            'seat' => ['required', 'integer', 'between:0,3'],
            'name' => ['required', 'string', 'min:2', 'max:20'],
        ];
    }
}
