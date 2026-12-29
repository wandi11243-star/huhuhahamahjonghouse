<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class TilePhotoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'mode' => ['sometimes', 'in:tile'],
            'photo' => ['required', 'string', $this->input('mode') === 'tile' ? 'max:150000' : 'max:3000000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['photo.*' => 'Foto terlalu besar atau kosong. Coba foto lagi.'];
    }
}
