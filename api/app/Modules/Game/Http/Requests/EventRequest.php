<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class EventRequest extends FormRequest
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
            'id' => ['nullable', 'integer'],
            'kind' => ['nullable', 'string', 'in:turnamen,komunitas'],
            'name' => ['required', 'string', 'min:3', 'max:120'],
            'date' => ['required', 'date_format:Y-m-d'],
            'time' => ['required', 'date_format:H:i'],
            'ruleset' => ['nullable', 'string', 'max:32'],
            'rounds' => ['nullable', 'integer', 'between:1,10'],
            'hands_per_round' => ['nullable', 'integer', 'between:1,16'],
            'max_players' => ['nullable', 'integer', 'between:4,200'],
            'table_ids' => ['nullable', 'array', 'max:30'],
            'table_ids.*' => ['integer'],
            'prize' => ['nullable', 'string', 'max:255'],
            'public_signup' => ['nullable', 'boolean'],
            'note' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
