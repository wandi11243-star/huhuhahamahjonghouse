<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Aturan main buatan pemilik: template kombinasi, cara bayar, pengali, angka dasar, nilai tiap kombinasi, dan perilaku dealer.
 */
class CustomRuleRequest extends FormRequest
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
            'name' => ['required', 'string', 'min:3', 'max:40'],
            'combos' => ['required', 'in:orama,hk,entry,none'],
            'pay' => ['required', 'in:orama,hk,saldo,chicken'],
            'table' => ['nullable', 'in:half,full,plain,custom'],
            'points' => ['nullable', 'array', 'size:14'],
            'points.*' => ['integer', 'between:0,100000'],
            'start' => ['nullable', 'integer', 'between:0,100000'],
            'mult' => ['nullable', 'array'],
            'mult.self' => ['nullable', 'integer', 'between:0,50'],
            'mult.win' => ['nullable', 'integer', 'between:0,50'],
            'mult.other' => ['nullable', 'integer', 'between:0,50'],
            'mult.from' => ['nullable', 'integer', 'between:0,50'],
            'mult.dealer' => ['nullable', 'integer', 'between:1,10'],
            'min_faan' => ['required', 'integer', 'between:0,200'],
            'max_faan' => ['required', 'integer', 'between:0,500'],
            'hands' => ['required', 'integer', 'between:1,16'],
            'kong_open' => ['required', 'integer', 'between:0,100'],
            'kong_closed' => ['required', 'integer', 'between:0,100'],
            'penalty' => ['required', 'integer', 'between:0,100'],
            'dealer_stays' => ['required', 'in:never,win,win_or_draw'],
            'values' => ['nullable', 'array', 'max:100'],
            'values.*.v' => ['required', 'integer', 'between:0,500'],
            'values.*.vj' => ['nullable', 'integer', 'between:0,500'],
            'patterns' => ['sometimes', 'array', 'list', 'max:50'],
            'patterns.*' => ['array:id,name,en,v,tiles,honorPair'],
            'patterns.*.id' => ['required', 'integer', 'distinct', 'between:1000,999999'],
            'patterns.*.name' => ['required', 'string', 'max:60', 'distinct:ignore_case'],
            'patterns.*.en' => ['nullable', 'string', 'max:60'],
            'patterns.*.v' => ['required', 'integer', 'between:1,500'],
            'patterns.*.honorPair' => ['required', 'boolean'],
            'patterns.*.tiles' => ['required', 'array', 'list', 'min:1', 'max:18'],
            'patterns.*.tiles.*' => ['required', 'string', 'regex:/\A(?:[mps][1-9]|w[eswn]|d[rgw])\z/'],
            'off' => ['nullable', 'array', 'max:100'],
            'off.*' => ['integer'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Isi nama aturan.',
            'name.min' => 'Nama aturan minimal 3 huruf.',
        ];
    }
}
