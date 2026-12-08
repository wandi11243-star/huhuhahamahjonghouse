<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ExclusionRequest extends FormRequest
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
            'member_id' => ['required', 'integer'],
            'season' => ['required', 'string', 'regex:/^\\d{4}-Q[1-4]$/'],
        ];
    }
}
