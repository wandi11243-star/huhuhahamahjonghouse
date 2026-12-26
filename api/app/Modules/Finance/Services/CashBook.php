<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Exceptions\DomainFail;
use App\Models\Account;
use App\Models\Staff;
use App\Support\AuditLogger;

/**
 * Transaksi kas manual (biaya, modal, prive, pindah kas-bank, pendapatan lain), jurnal manual pemilik,
 * dan pengelolaan daftar akun.
 */
class CashBook
{
    public const TYPES = [
        'biaya' => 'Biaya operasional',
        'modal' => 'Setor modal pemilik',
        'prive' => 'Ambil uang pemilik',
        'pindah' => 'Pindah kas dan bank',
        'pendapatan' => 'Pendapatan lain',
    ];

    /** Pemisah nama biaya dan keterangan di memo jurnal biaya lain-lain. */
    public const NAME_SEPARATOR = ' · ';

    public function __construct(private readonly JournalService $journals, private readonly AuditLogger $audit) {}

    /**
     * @param  array{type: string, amount: int, memo?: string|null, name?: string|null, method?: string|null, account?: string|null, direction?: string|null}  $in
     * @return int id jurnal
     */
    public function record(array $in, Staff $staff): int
    {
        $type = $in['type'];
        if ($type !== 'biaya' && $staff->role !== 'owner') {
            throw DomainFail::forbidden('Kasir hanya bisa mencatat biaya.');
        }
        $day = $this->journals->assertOpen();
        $n = $in['amount'];
        $note = $this->note($in);
        $src = Acc::cashAccount((string) ($in['method'] ?? 'tunai'));

        $lines = match ($type) {
            'biaya' => $this->expenseLines($in['account'] ?? '', $n, $src),
            'modal' => [[$src, $n, 0], [Acc::MODAL, 0, $n]],
            'prive' => [[Acc::PRIVE, $n, 0], [$src, 0, $n]],
            'pendapatan' => [[$src, $n, 0], [Acc::LAIN, 0, $n]],
            default => ($in['direction'] ?? '') === 'ke_kas'
                ? [[Acc::KAS, $n, 0], [Acc::BANK, 0, $n]]
                : [[Acc::BANK, $n, 0], [Acc::KAS, 0, $n]],
        };

        $id = (int) $this->journals->post($day, $type, null, self::TYPES[$type].': '.$note, $lines, $staff->id);
        $this->audit->record('transaksi_kas', "{$type} {$n} {$note}", $staff->id);

        return $id;
    }

    /**
     * @param  list<array{account: string, debit: int, credit: int}>  $lines
     */
    public function manual(string $memo, array $lines, Staff $staff): int
    {
        $day = $this->journals->assertOpen();
        $known = Account::query()->pluck('code')->all();
        foreach ($lines as $l) {
            if (! in_array($l['account'], $known, true)) {
                throw new DomainFail("Akun {$l['account']} tidak dikenal.", 422, 'validasi');
            }
        }
        $debit = array_sum(array_column($lines, 'debit'));
        $credit = array_sum(array_column($lines, 'credit'));
        if ($debit !== $credit || $debit === 0) {
            throw new DomainFail('Total debit dan kredit harus sama.', 422, 'validasi');
        }

        $id = (int) $this->journals->post(
            $day,
            'manual',
            null,
            $memo,
            array_map(fn (array $l): array => [$l['account'], $l['debit'], $l['credit']], $lines),
            $staff->id,
        );
        $this->audit->record('jurnal_manual', $memo, $staff->id);

        return $id;
    }

    /**
     * Tambah akun baru atau ubah nama / status akun yang ada. Akun sistem tidak boleh dinonaktifkan.
     *
     * @param  array{code: string, name: string, type?: string|null, active?: bool|null, create?: bool|null}  $in
     */
    public function saveAccount(array $in): void
    {
        $name = trim($in['name']);
        if (! empty($in['create'])) {
            Account::query()->create(['code' => $in['code'], 'name' => $name, 'type' => $in['type'], 'is_system' => false, 'active' => true]);

            return;
        }
        $account = Account::query()->find($in['code']);
        if ($account === null) {
            throw DomainFail::notFound('Akun tidak ditemukan.');
        }
        $active = $in['active'] ?? true;
        if ($account->is_system && $active === false) {
            throw DomainFail::conflict('Akun sistem tidak bisa dinonaktifkan.');
        }
        $account->update(['name' => $name, 'active' => $active]);
    }

    /**
     * Keterangan jurnal. Biaya lain-lain diawali nama biayanya supaya bisa dirinci di laporan untung rugi.
     *
     * @param  array{type: string, memo?: string|null, name?: string|null, account?: string|null}  $in
     */
    private function note(array $in): string
    {
        $memo = trim((string) ($in['memo'] ?? ''));
        if ($in['type'] !== 'biaya' || ($in['account'] ?? null) !== Acc::BEBAN_LAIN) {
            return $memo;
        }
        $name = trim(str_replace(trim(self::NAME_SEPARATOR), ' ', (string) ($in['name'] ?? '')));
        $room = 255 - mb_strlen(self::TYPES['biaya'].': '.$name.self::NAME_SEPARATOR);

        return $memo === '' ? $name : $name.self::NAME_SEPARATOR.mb_substr($memo, 0, $room);
    }

    /**
     * @return list<array{0: string, 1: int, 2: int}>
     */
    private function expenseLines(string $code, int $n, string $src): array
    {
        $account = Account::query()->where('code', $code)->where('type', 'beban')->where('active', true)->first();
        if ($account === null) {
            throw new DomainFail('Pilih akun biaya.', 422, 'validasi');
        }

        return [[$account->code, $n, 0], [$src, 0, $n]];
    }
}
