<?php

declare(strict_types=1);

namespace App\Modules\Venue\Http\Requests;

use App\Modules\Game\Services\RuleBook;
use App\Modules\Venue\Services\SettingsService;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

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
            'game_ruleset' => ['nullable', 'string', 'max:50', function (string $attribute, mixed $value, Closure $fail): void {
                if ($value !== null && $value !== '' && ! RuleBook::exists((string) $value)) {
                    $fail('Aturan utama tidak dikenal.');
                }
            }],
            'prize_1' => ['nullable', 'string', 'max:200'],
            'prize_2' => ['nullable', 'string', 'max:200'],
            'prize_3' => ['nullable', 'string', 'max:200'],
            'tv_seconds' => ['sometimes', 'required', 'integer', 'between:5,120'],
            'tv_theme' => ['sometimes', 'required', Rule::in(SettingsService::TV_THEMES)],
            'tv_rotate' => ['sometimes', 'required', 'in:0,1'],
            'pos_tabs' => ['sometimes', 'required', 'string', 'max:100', $this->posTabs(...)],
            'features_off' => ['sometimes', 'nullable', 'string', 'max:100', $this->features(...)],
            'rules_off' => ['sometimes', 'nullable', 'string', 'max:200', $this->rulesOff(...)],
            'rule_dealer' => ['sometimes', 'nullable', 'string', 'max:300', $this->ruleDealer(...)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['tv_seconds.*' => 'Waktu ganti papan TV harus 5 sampai 120 detik.', 'tv_theme.*' => 'Tema TV tidak dikenal.'];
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

    /**
     * Aturan main yang dimatikan, dipisah koma. Aturan utama harus tetap menyala.
     */
    private function rulesOff(string $attribute, mixed $value, Closure $fail): void
    {
        $off = array_filter(explode(',', (string) $value));
        $main = (string) ($this->input('game_ruleset') ?: app(SettingsService::class)->get('game_ruleset', 'orama108'));
        if (array_filter($off, fn (string $k): bool => ! RuleBook::exists($k)) !== [] || count(array_unique($off)) !== count($off)) {
            $fail('Aturan yang dimatikan tidak dikenal.');
        } elseif (in_array($main, $off, true)) {
            $fail('Aturan utama tidak bisa dimatikan. Ganti aturan utama dulu.');
        }
    }

    /**
     * Pilihan dealer aturan bawaan, "kunci:pilihan" dipisah koma.
     */
    private function ruleDealer(string $attribute, mixed $value, Closure $fail): void
    {
        $keys = [];
        foreach (array_filter(explode(',', (string) $value)) as $pair) {
            [$key, $mode] = array_pad(explode(':', $pair, 2), 2, '');
            if (! in_array($key, RuleBook::dealerKeys(), true) || ! in_array($mode, ['never', 'win', 'win_or_draw'], true) || in_array($key, $keys, true)) {
                $fail('Pilihan dealer tidak dikenal.');

                return;
            }
            $keys[] = $key;
        }
    }

    /**
     * Daftar fitur yang ditahan, dipisah koma. Kosong berarti semua fitur menyala.
     */
    private function features(string $attribute, mixed $value, Closure $fail): void
    {
        $off = explode(',', (string) $value);
        if (array_diff($off, SettingsService::FEATURES) !== [] || count(array_unique($off)) !== count($off)) {
            $fail('Fitur yang ditahan tidak dikenal.');
        }
    }
}
