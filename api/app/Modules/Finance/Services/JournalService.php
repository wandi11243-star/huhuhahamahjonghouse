<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Exceptions\DomainFail;
use App\Models\DayClose;
use App\Models\Journal;
use App\Models\JournalLine;
use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Buku besar double-entry. Setiap jurnal wajib seimbang (debit = kredit); jurnal yang tidak seimbang
 * dianggap bug program dan ditolak, bukan salah input pengguna.
 */
class JournalService
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * Semua tulisan uang memanggil ini dulu: hari usaha yang sudah ditutup tidak boleh bertambah transaksi.
     */
    public function assertOpen(): string
    {
        $day = $this->settings->today();
        if (DayClose::query()->where('day', $day)->where('closed', true)->exists()) {
            throw DomainFail::conflict("Hari usaha {$day} sudah ditutup. Pemilik bisa membukanya kembali di menu Tutup hari.");
        }

        return $day;
    }

    /**
     * Catat satu jurnal. Tiap baris: [kode akun, debit, kredit]. Baris bernilai nol dibuang; angka negatif
     * dibalik ke sisi lawan; debit dan kredit pada baris yang sama dinetralkan.
     *
     * @param  list<array{0: string, 1?: int|float, 2?: int|float}>  $lines
     * @return int|null id jurnal, atau null bila semua baris nol
     */
    public function post(string $day, string $refType, ?int $refId, string $memo, array $lines, ?int $staffId = null): ?int
    {
        $clean = [];
        foreach ($lines as $line) {
            $debit = (int) round($line[1] ?? 0);
            $credit = (int) round($line[2] ?? 0);
            if ($debit < 0) {
                $credit -= $debit;
                $debit = 0;
            }
            if ($credit < 0) {
                $debit -= $credit;
                $credit = 0;
            }
            $net = min($debit, $credit);
            $debit -= $net;
            $credit -= $net;
            if ($debit !== 0 || $credit !== 0) {
                $clean[] = [$line[0], $debit, $credit];
            }
        }

        $debits = array_sum(array_column($clean, 1));
        $credits = array_sum(array_column($clean, 2));
        if ($debits !== $credits) {
            throw new LogicException("Jurnal {$refType} #{$refId} tidak seimbang: debit {$debits}, kredit {$credits}");
        }
        if ($clean === []) {
            return null;
        }

        return DB::transaction(function () use ($day, $refType, $refId, $memo, $clean, $staffId): int {
            $journal = Journal::query()->create([
                'business_day' => $day,
                'ref_type' => $refType,
                'ref_id' => $refId,
                'memo' => mb_substr($memo, 0, 255),
                'staff_id' => $staffId ?? Auth::guard('staff')->id(),
                'occurred_at' => now(),
            ]);
            JournalLine::query()->insert(array_map(
                fn (array $l): array => ['journal_id' => $journal->id, 'account' => $l[0], 'debit' => $l[1], 'credit' => $l[2]],
                $clean,
            ));

            return $journal->id;
        });
    }

    /**
     * Membalik semua jurnal milik satu referensi, misalnya saat tagihan lunas dibatalkan.
     */
    public function reverse(string $day, string $refType, int $refId, string $newType, string $memo): ?int
    {
        $rows = DB::table('journal_lines as l')
            ->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('j.ref_type', $refType)
            ->where('j.ref_id', $refId)
            ->groupBy('l.account')
            ->selectRaw('l.account, SUM(l.debit) as debit, SUM(l.credit) as credit')
            ->get();

        $lines = [];
        foreach ($rows as $row) {
            $lines[] = [$row->account, (int) $row->credit, (int) $row->debit];
        }

        return $this->post($day, $newType, $refId, $memo, $lines);
    }

    /**
     * Saldo debit-kredit satu akun sampai (termasuk) hari tertentu.
     */
    public function accountBalance(string $code, string $uptoDay): int
    {
        return (int) DB::table('journal_lines as l')
            ->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', $code)
            ->where('j.business_day', '<=', $uptoDay)
            ->sum(DB::raw('l.debit - l.credit'));
    }
}
