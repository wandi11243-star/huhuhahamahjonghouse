<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReservationStatusRequest extends FormRequest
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
            'status' => ['required', 'string', 'in:aktif,datang,batal,tidak_datang'],
        ];
    }
}
