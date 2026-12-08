<?php

declare(strict_types=1);

namespace App\Modules\Member\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BuyHoursRequest extends FormRequest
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
            'pack_id' => ['required', 'integer'],
            'method' => ['required', 'string', 'in:tunai,qris,transfer'],
        ];
    }
}
