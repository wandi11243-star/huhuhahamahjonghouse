<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RewardRequest extends FormRequest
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
            'name' => ['required', 'string', 'min:3', 'max:100', 'not_regex:/\b(uang|tunai|cash|saldo|deposit)\b/i'],
            'points' => ['required', 'integer', 'min:1', 'max:10000000'],
            'kind' => ['required', 'string', 'in:potongan,produk,jam'],
            'value' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'product_id' => ['nullable', 'integer'],
            'minutes' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'active' => ['nullable', 'boolean'],
        ];
    }
}
