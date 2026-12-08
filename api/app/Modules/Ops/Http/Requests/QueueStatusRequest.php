<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class QueueStatusRequest extends FormRequest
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
            'status' => ['required', 'string', 'in:menunggu,dipanggil,duduk,batal'],
            'table_id' => ['nullable', 'integer'],
        ];
    }
}
