<?php

declare(strict_types=1);

namespace App\Modules\Admin\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PricingRequest extends FormRequest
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
            'types' => ['nullable', 'array', 'max:20'],
            'types.*.id' => ['nullable', 'integer'],
            'types.*.name' => ['required', 'string', 'min:2', 'max:60'],
            'types.*.color' => ['nullable', 'string', 'max:16'],
            'types.*.rate_weekday' => ['required', 'integer', 'min:1', 'max:100000000'],
            'types.*.rate_weekend' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'types.*.rate_holiday' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'types.*.active' => ['nullable', 'boolean'],
            'packages' => ['nullable', 'array', 'max:50'],
            'packages.*.id' => ['nullable', 'integer'],
            'packages.*.name' => ['required', 'string', 'min:2', 'max:60'],
            'packages.*.minutes' => ['required', 'integer', 'min:30', 'max:1440'],
            'packages.*.price_weekday' => ['required', 'integer', 'min:0', 'max:100000000'],
            'packages.*.price_weekend' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'packages.*.price_holiday' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'packages.*.type_ids' => ['nullable', 'array'],
            'packages.*.type_ids.*' => ['integer'],
            'packages.*.active' => ['nullable', 'boolean'],
            'happy' => ['nullable', 'array', 'max:20'],
            'happy.*.id' => ['nullable', 'integer'],
            'happy.*.name' => ['required', 'string', 'min:2', 'max:60'],
            'happy.*.days' => ['nullable', 'array', 'max:7'],
            'happy.*.days.*' => ['integer', 'between:0,6'],
            'happy.*.start_min' => ['required', 'integer', 'between:0,1440'],
            'happy.*.end_min' => ['required', 'integer', 'between:0,1440'],
            'happy.*.rates' => ['nullable', 'array'],
            'happy.*.active' => ['nullable', 'boolean'],
            'holidays' => ['nullable', 'array', 'max:400'],
            'holidays.*.day' => ['required', 'date_format:Y-m-d'],
            'holidays.*.name' => ['nullable', 'string', 'max:80'],
            'discounts' => ['nullable', 'array', 'max:30'],
            'discounts.*.id' => ['nullable', 'integer'],
            'discounts.*.name' => ['nullable', 'string', 'max:60'],
            'discounts.*.pct' => ['required', 'numeric', 'between:0,100'],
            'discounts.*.stackable' => ['nullable', 'boolean'],
            'discounts.*.active' => ['nullable', 'boolean'],
            'packs' => ['nullable', 'array', 'max:30'],
            'packs.*.id' => ['nullable', 'integer'],
            'packs.*.name' => ['required', 'string', 'min:2', 'max:60'],
            'packs.*.minutes' => ['required', 'integer', 'min:60', 'max:100000'],
            'packs.*.price' => ['required', 'integer', 'min:1', 'max:100000000'],
            'packs.*.bonus_points' => ['nullable', 'integer', 'min:0'],
            'packs.*.active' => ['nullable', 'boolean'],
            'billing' => ['nullable', 'array'],
            'billing.*' => ['integer', 'min:0', 'max:100000'],
        ];
    }
}
