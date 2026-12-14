<?php

declare(strict_types=1);

namespace App\Modules\Pos\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SplitBillRequest extends FormRequest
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
            'split' => ['present', 'nullable', 'array'],
            'split.people' => ['required_with:split', 'array', 'max:10'],
            'split.people.*.name' => ['present', 'nullable', 'string', 'max:64'],
            'split.people.*.memberId' => ['nullable', 'integer'],
            'split.people.*.key' => ['nullable', 'string', 'max:80'],
            'split.people.*.edited' => ['nullable', 'boolean'],
            'split.people.*.spans' => ['required', 'array', 'min:1', 'max:20'],
            'split.people.*.spans.*' => ['array', 'size:2'],
            'split.people.*.spans.*.*' => ['nullable', 'numeric'],
            'split.owners' => ['nullable', 'array', 'max:200'],
            'split.owners.*' => ['integer', 'between:0,9'],
            'split.seen' => ['nullable', 'array', 'max:50'],
            'split.seen.*' => ['string', 'max:80'],
        ];
    }
}
