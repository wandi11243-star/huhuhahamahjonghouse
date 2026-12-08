<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StaffSeatRequest extends FormRequest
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
            'seat' => ['required', 'integer', 'between:0,3'],
            'member_id' => ['nullable', 'integer'],
            'guest_name' => ['nullable', 'string', 'max:20'],
        ];
    }
}
