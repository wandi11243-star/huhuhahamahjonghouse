<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Requests;

use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\CashBook;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CashTransactionRequest extends FormRequest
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
        // Biaya lain-lain wajib diberi nama; keterangannya jadi boleh kosong.
        $isOtherExpense = $this->input('type') === 'biaya' && $this->input('account') === Acc::BEBAN_LAIN;

        return [
            'type' => ['required', Rule::in(array_keys(CashBook::TYPES))],
            'amount' => ['required', 'integer', 'min:1', 'max:1000000000000'],
            'method' => ['required_unless:type,pindah', 'nullable', Rule::in(['tunai', 'bank'])],
            'account' => ['nullable', 'string', 'max:8'],
            'direction' => ['required_if:type,pindah', 'nullable', Rule::in(['ke_kas', 'ke_bank'])],
            'name' => [Rule::requiredIf($isOtherExpense), 'nullable', 'string', 'min:3', 'max:40'],
            'memo' => [Rule::requiredIf(! $isOtherExpense), 'nullable', 'string', 'min:3', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'type.*' => 'Pilih jenis transaksi.',
            'amount.*' => 'Isi jumlah uang.',
            'method.*' => 'Pilih dibayar dari kas tunai atau bank.',
            'direction.*' => 'Pilih arah pemindahan.',
            'name.*' => 'Isi nama biayanya, 3 sampai 40 huruf.',
            'memo.*' => 'Isi keterangan transaksi.',
        ];
    }
}
