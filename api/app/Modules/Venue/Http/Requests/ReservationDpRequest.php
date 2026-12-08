<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReservationDpRequest extends FormRequest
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
            'amount' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'method' => ['nullable', 'string', 'in:tunai,qris,transfer,bank'],
            'action' => ['nullable', 'string', 'in:hangus,kembalikan'],
        ];
    }
}
