<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Requests;

use App\Modules\Venue\Services\SettingsService;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class SettingsRequest extends FormRequest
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
            'qris_image' => ['nullable', 'string', 'max:3000000'],
            'venue_logo' => ['nullable', 'string', 'max:3000000'],
            'game_ruleset' => ['nullable', 'string', 'max:50'],
            'prize_1' => ['nullable', 'string', 'max:200'],
            'prize_2' => ['nullable', 'string', 'max:200'],
            'prize_3' => ['nullable', 'string', 'max:200'],
            'pos_tabs' => ['sometimes', 'required', 'string', 'max:100', $this->posTabs(...)],
        ];
    }

    /**
     * Daftar dipisah koma: 1 sampai 4 menu yang dikenal, tanpa pengulangan.
     */
    private function posTabs(string $attribute, mixed $value, Closure $fail): void
    {
        $tabs = explode(',', (string) $value);
        if (count($tabs) > 4 || array_diff($tabs, SettingsService::POS_TABS) !== [] || count(array_unique($tabs)) !== count($tabs)) {
            $fail('Pilih 1 sampai 4 menu yang berbeda untuk tab bawah.');
        }
    }
}
