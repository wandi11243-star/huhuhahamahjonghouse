<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class HandRequest extends FormRequest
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
            'kind' => ['required', 'string', 'in:menang,seri,kong,penalti,manual'],
            'winner' => ['nullable', 'integer', 'between:0,3'],
            'from' => ['nullable', 'integer', 'between:0,3'],
            'seat' => ['nullable', 'integer', 'between:0,3'],
            'kong' => ['nullable', 'string', 'in:terbuka,tertutup'],
            'note' => ['nullable', 'string', 'max:60'],
            'scores' => ['nullable', 'array', 'max:4'],
            'scores.*' => ['integer'],
            'input' => ['nullable', 'array'],
            'input.mode' => ['nullable', 'string', 'in:combos,tiles,instant,points'],
            'input.points' => ['nullable', 'integer', 'between:1,10000'],
            'input.instant' => ['nullable', 'string', 'in:4joker,8bunga'],
            'input.tiles' => ['nullable', 'array', 'max:26'],
            'input.tiles.*' => ['string', 'max:3'],
            'input.picks' => ['nullable', 'array'],
            'input.jokers' => ['nullable', 'integer', 'between:0,4'],
            'input.concealed' => ['nullable', 'boolean'],
            'input.noFlowers' => ['nullable', 'boolean'],
        ];
    }
}
