<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use App\Support\PageInput;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Hapus dan pulihkan catatan keuangan yang diketik sendiri. Catatan dari penjualan, belanja, dan deposit tidak bisa dihapus
 * di sini karena terikat tagihan, stok, atau saldo member; yang itu dibatalkan dari layarnya masing-masing.
 */
class JournalArchive
{
    public const TYPES = ['biaya', 'modal', 'prive', 'pindah', 'pendapatan', 'manual'];

    public function __construct(private readonly AuditLogger $audit) {}

    public function delete(int $journalId, string $reason, int $staffId): void
    {
        DB::transaction(function () use ($journalId, $reason, $staffId): void {
            $j = DB::table('journals')->where('id', $journalId)->lockForUpdate()->first() ?? throw DomainFail::notFound('Catatan tidak ditemukan.');
            if (! in_array($j->ref_type, self::TYPES, true)) {
                throw DomainFail::conflict('Catatan ini dibuat otomatis. Batalkan dari tagihan, belanja, atau deposit asalnya.');
            }
            $this->assertDayOpen((string) $j->business_day);
            $lines = DB::table('journal_lines')->where('journal_id', $journalId)->orderBy('id')->get(['account', 'debit', 'credit']);
            DB::table('deleted_journals')->insert([
                'journal_id' => $j->id, 'business_day' => $j->business_day, 'ref_type' => $j->ref_type, 'memo' => $j->memo, 'lines' => $lines->toJson(),
                'staff_id' => $j->staff_id, 'occurred_at' => $j->occurred_at, 'reason' => mb_substr($reason, 0, 255), 'deleted_by' => $staffId, 'deleted_at' => now(),
            ]);
            DB::table('journal_lines')->where('journal_id', $journalId)->delete();
            DB::table('journals')->where('id', $journalId)->delete();
            $this->audit->record('hapus_pembukuan', "#{$j->id} {$j->memo} Rp{$lines->sum('debit')}: {$reason}", $staffId);
        });
    }

    public function restore(int $id, int $staffId): void
    {
        DB::transaction(function () use ($id, $staffId): void {
            $d = DB::table('deleted_journals')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Catatan tidak ditemukan.');
            if ($d->restored_at !== null) {
                throw DomainFail::conflict('Catatan ini sudah dipulihkan.');
            }
            $this->assertDayOpen((string) $d->business_day);
            DB::table('journals')->insert(['id' => $d->journal_id, 'business_day' => $d->business_day, 'ref_type' => $d->ref_type, 'memo' => $d->memo,
                'staff_id' => $d->staff_id, 'occurred_at' => $d->occurred_at]);
            DB::table('journal_lines')->insert(array_map(fn (array $l): array => ['journal_id' => $d->journal_id] + $l, json_decode((string) $d->lines, true)));
            DB::table('deleted_journals')->where('id', $id)->update(['restored_at' => now(), 'restored_by' => $staffId]);
            $this->audit->record('pulihkan_pembukuan', "#{$d->journal_id} {$d->memo}", $staffId);
        });
    }

    /**
     * Catatan yang sedang terhapus.
     *
     * @return array{rows: list<array<string, mixed>>, meta: array<string, int>}
     */
    public function page(PageInput $page): array
    {
        $q = DB::table('deleted_journals as d')->leftJoin('staff as s', 's.id', '=', 'd.staff_id')->leftJoin('staff as x', 'x.id', '=', 'd.deleted_by')
            ->whereNull('d.restored_at')->orderByDesc('d.id');
        ['rows' => $rows, 'meta' => $meta] = $page->get($q, ['d.*', 's.name as staff_name', 'x.name as deleted_name']);
        $names = DB::table('accounts')->pluck('name', 'code');

        return ['rows' => $rows->map(fn (object $d): array => ['lines' => array_map(
            fn (array $l): array => $l + ['name' => $names[$l['account']] ?? $l['account']],
            json_decode((string) $d->lines, true),
        )] + (array) $d)->all(), 'meta' => $meta];
    }

    private function assertDayOpen(string $day): void
    {
        if (DB::table('day_closes')->where('day', $day)->where('closed', true)->exists()) {
            throw DomainFail::conflict("Hari usaha {$day} sudah ditutup. Buka dulu harinya di Tutup kasir, lalu coba lagi.");
        }
    }

    /**
     * Jurnal satu rentang, per halaman, dengan saringan jenis dan kata di keterangan.
     *
     * @return array{rows: list<array<string, mixed>>, meta: array<string, int>}
     */
    public function journals(string $from, string $to, ?string $type, ?string $search, PageInput $page): array
    {
        $q = DB::table('journals as j')->leftJoin('staff as st', 'st.id', '=', 'j.staff_id')
            ->whereBetween('j.business_day', [$from, $to])
            ->when($type === 'sendiri', fn (Builder $x) => $x->whereIn('j.ref_type', self::TYPES))
            ->when($type !== null && $type !== 'sendiri', fn (Builder $x) => $x->where('j.ref_type', $type))
            ->when($search !== null && $search !== '', fn (Builder $x) => $x->where('j.memo', 'like', '%'.addcslashes((string) $search, '%_\\').'%'))
            ->orderByDesc('j.id');
        ['rows' => $journals, 'meta' => $meta] = $page->get($q, ['j.*', 'st.name as staff_name']);
        $lines = DB::table('journal_lines as l')->join('accounts as a', 'a.code', '=', 'l.account')
            ->whereIn('l.journal_id', $journals->pluck('id'))->orderBy('l.id')->get(['l.*', 'a.name'])->groupBy('journal_id');

        return ['rows' => $journals->map(fn (object $j): array => [
            ...(array) $j,
            'own' => in_array($j->ref_type, self::TYPES, true),
            'lines' => ($lines[$j->id] ?? collect())->map(fn (object $l): array => (array) $l)->values()->all(),
        ])->values()->all(), 'meta' => $meta];
    }
}
