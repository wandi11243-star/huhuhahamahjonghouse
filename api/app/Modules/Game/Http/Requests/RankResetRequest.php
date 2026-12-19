<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RankResetRequest extends FormRequest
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
            'scope' => ['required', 'in:malam,semua'],
            'member_id' => ['nullable', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
        ];
    }
}
