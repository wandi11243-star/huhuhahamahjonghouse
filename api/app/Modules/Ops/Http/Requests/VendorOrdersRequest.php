<?php

declare(strict_types=1);

namespace App\Modules\Ops\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VendorOrdersRequest extends FormRequest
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
            'day' => ['nullable', 'date_format:Y-m-d'],
            'partner' => ['nullable', 'integer'],
            'state' => ['nullable', 'in:belum,dikirim,diproses,diantar,dihapus'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'day.*' => 'Tanggal tidak valid.',
            'state.*' => 'Status tidak valid.',
        ];
    }
}
