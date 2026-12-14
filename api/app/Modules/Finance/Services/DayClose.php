<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Exceptions\DomainFail;
use App\Models\DayClose as DayCloseModel;
use App\Models\Staff;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use App\Support\BusinessDay;
use Illuminate\Support\Facades\DB;

/**
 * Tutup kasir: cocokkan angka POS dengan uang yang benar-benar ada (actual) per metode bayar, bukukan selisih kas,
 * kunci hari, dan buka kembali (pemilik). Tunai adalah isi laci: modal laci ditambah
 * kas masuk dikurangi kas keluar hari itu, supaya kasir cukup menghitung semua uang di laci.
 */
class DayClose
{
    public const METHODS = ['tunai', 'qris', 'transfer', 'edc'];

    /** Selisih per metode sampai angka ini masih wajar, jadi catatan tidak wajib. */
    public const TOLERANCE = 5000;

    /** Mutasi kas yang tidak lewat laci kasir: setor modal, ambil pemilik, pindah ke bank, dan selisih yang sudah dibukukan. */
    private const NOT_TAKINGS = ['modal', 'prive', 'pindah', 'selisih_kas'];

    public function __construct(
        private readonly JournalService $journals,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * Ringkasan sebelum menutup: kas menurut buku, mutasi kas, QRIS, meja/tagihan/shift yang masih terbuka.
     *
     * @return array<string, mixed>
     */
    public function preview(string $day): array
    {
        $moves = DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', Acc::KAS)->where('j.business_day', $day)->groupBy('j.ref_type')
            ->selectRaw('j.ref_type, SUM(l.debit) as masuk, SUM(l.credit) as keluar')->get()
            ->map(fn (object $r): array => ['ref_type' => $r->ref_type, 'masuk' => (int) $r->masuk, 'keluar' => (int) $r->keluar])->all();

        $record = DB::table('day_closes as d')->leftJoin('staff as st', 'st.id', '=', 'd.staff_id')
            ->where('d.day', $day)->first(['d.*', 'st.name as staff_name']);

        return [
            'day' => $day,
            'pos' => $this->pos($day),
            'lines' => $record?->closed ? $this->lines($record) : [],
            'opening_cash' => $this->openingCash($day),
            'cash_moves' => array_values(array_filter($moves, fn (array $m): bool => ! in_array($m['ref_type'], self::NOT_TAKINGS, true))),
            'tolerance' => self::TOLERANCE,
            'running' => DB::table('table_sessions as ts')->join('venue_tables as t', 't.id', '=', 'ts.table_id')
                ->whereNull('ts.ended_at')->get(['t.name', 'ts.started_at'])->map(fn (object $r): array => (array) $r)->all(),
            'open_bills' => DB::table('bills as b')->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')
                ->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')->where('b.status', 'open')
                ->get(['b.id', DB::raw('COALESCE(t.name, b.label) as place'), 'b.total'])->map(fn (object $r): array => (array) $r)->all(),
            'open_shifts' => DB::table('shifts as sh')->join('staff as st', 'st.id', '=', 'sh.staff_id')
                ->whereNull('sh.closed_at')->get(['sh.*', 'st.name as staff_name'])->map(fn (object $r): array => (array) $r)->all(),
            'record' => $record,
            'venue' => $this->settings->get('venue_name'),
        ];
    }

    /**
     * Angka menurut POS per metode bayar pada satu hari usaha.
     *
     * @return array{tunai: int, qris: int, transfer: int, edc: int}
     */
    public function pos(string $day): array
    {
        $sum = array_fill_keys(self::METHODS, 0);
        $sum['tunai'] = $this->openingCash($day) + (int) DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', Acc::KAS)->where('j.business_day', $day)->whereNotIn('j.ref_type', self::NOT_TAKINGS)
            ->selectRaw('COALESCE(SUM(l.debit - l.credit), 0) AS v')->value('v');

        $received = [
            DB::table('payments')->where('voided', false)->where('business_day', $day)->groupBy('method')->selectRaw('method, SUM(amount) AS v')->get(),
            DB::table('deposit_moves')->where('kind', 'topup')->where('business_day', $day)->groupBy('method')->selectRaw('method, SUM(amount) AS v')->get(),
            DB::table('reservations')->where('dp_status', '!=', 'tidak')->where('dp_day', $day)->groupBy('dp_method')->selectRaw('dp_method AS method, SUM(dp_amount) AS v')->get(),
        ];
        foreach ($received as $rows) {
            foreach ($rows as $row) {
                $method = $row->method === 'bank' ? 'transfer' : $row->method;
                if (in_array($method, ['qris', 'transfer', 'edc'], true)) {
                    $sum[$method] += (int) $row->v;
                }
            }
        }

        return $sum;
    }

    /**
     * Modal laci = modal shift pertama pada hari itu. Shift berikutnya menghitung laci yang sama, jadi tidak dijumlahkan.
     */
    private function openingCash(string $day): int
    {
        [$from, $to] = BusinessDay::range($day, (int) $this->settings->get('day_cutoff'));
        $shift = DB::table('shifts')->whereBetween('opened_at', [$from, $to])->orderBy('opened_at')->first()
            ?? DB::table('shifts')->where('opened_at', '<', $from)->whereNull('closed_at')->orderBy('opened_at')->first();

        return (int) ($shift->opening_cash ?? 0);
    }

    /**
     * Tutup kasir. Selisih tunai dibukukan ke akun Selisih kas, dan semua shift yang masih terbuka ikut ditutup.
     *
     * @param  array<string, int>  $actual  uang yang benar-benar ada per metode bayar
     * @return array<string, mixed>
     */
    public function close(string $day, array $actual, string $note, Staff $staff): array
    {
        if ($staff->role !== 'owner' && $day !== $this->settings->today()) {
            throw DomainFail::forbidden('Kasir hanya bisa menutup hari ini.');
        }

        DB::transaction(function () use ($day, $actual, $note, $staff): void {
            $existing = DayCloseModel::query()->where('day', $day)->lockForUpdate()->first();
            if ($existing?->closed) {
                throw DomainFail::conflict('Hari ini sudah ditutup.');
            }

            $lines = [];
            foreach ($this->pos($day) as $method => $pos) {
                // Metode yang dipakai hari itu wajib diisi: kosong berarti belum dicek, bukan nol.
                if (! isset($actual[$method]) && $pos !== 0) {
                    throw new DomainFail('Isi kolom Actual untuk semua metode yang dipakai hari ini.', 422, 'validasi');
                }
                $lines[$method] = ['day' => $day, 'method' => $method, 'pos' => $pos, 'actual' => (int) ($actual[$method] ?? 0)];
            }
            $off = array_filter($lines, fn (array $l): bool => abs($l['actual'] - $l['pos']) > self::TOLERANCE);
            if ($off !== [] && mb_strlen(trim($note)) < 3) {
                throw new DomainFail('Ada selisih. Isi catatan dulu.', 422, 'validasi');
            }

            $diff = $lines['tunai']['actual'] - $lines['tunai']['pos'];
            $this->postCashDifference($day, $diff, $staff->id);

            DayCloseModel::query()->updateOrCreate(['day' => $day], [
                'cash_system' => $lines['tunai']['pos'],
                'cash_counted' => $lines['tunai']['actual'],
                'qris_system' => $lines['qris']['pos'],
                'qris_counted' => $lines['qris']['actual'],
                'note' => mb_substr($note, 0, 255),
                'closed' => true,
                'staff_id' => $staff->id,
                'occurred_at' => now(),
            ]);
            DB::table('day_close_lines')->upsert(array_values($lines), ['day', 'method'], ['pos', 'actual']);
            if ($day === $this->settings->today()) {
                DB::table('shifts')->whereNull('closed_at')->update(['closed_at' => now(), 'closed_by' => $staff->id, 'note' => 'Ditutup bersama tutup kasir']);
            }
            $total = array_sum(array_map(fn (array $l): int => $l['actual'] - $l['pos'], $lines));
            $this->audit->record('tutup_hari', "{$day} selisih kas {$diff}, selisih semua metode {$total}", $staff->id);
        });

        return $this->preview($day);
    }

    /**
     * Saat hari dibuka lalu ditutup ulang, hanya perubahan selisihnya yang dibukukan.
     */
    private function postCashDifference(string $day, int $diff, int $staffId): void
    {
        $booked = (int) DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', Acc::KAS)->where('j.business_day', $day)->where('j.ref_type', 'selisih_kas')
            ->selectRaw('COALESCE(SUM(l.debit - l.credit), 0) AS v')->value('v');
        $delta = $diff - $booked;
        if ($delta === 0) {
            return;
        }
        $this->journals->post($day, 'selisih_kas', null, "Selisih kas tutup hari {$day}", $delta > 0
            ? [[Acc::KAS, $delta, 0], [Acc::SELISIH_KAS, 0, $delta]]
            : [[Acc::SELISIH_KAS, -$delta, 0], [Acc::KAS, 0, -$delta]], $staffId);
    }

    /**
     * Hari yang ditutup sebelum ada rincian per metode hanya punya angka tunai dan QRIS.
     *
     * @return list<array{method: string, pos: int, actual: int}>
     */
    private function lines(object $record): array
    {
        $rows = DB::table('day_close_lines')->where('day', $record->day)->get()->keyBy('method');
        if ($rows->isEmpty()) {
            return [
                ['method' => 'tunai', 'pos' => (int) $record->cash_system, 'actual' => (int) $record->cash_counted],
                ['method' => 'qris', 'pos' => (int) $record->qris_system, 'actual' => (int) $record->qris_counted],
            ];
        }

        return array_map(fn (string $m): array => [
            'method' => $m, 'pos' => (int) ($rows[$m]->pos ?? 0), 'actual' => (int) ($rows[$m]->actual ?? 0),
        ], self::METHODS);
    }

    public function reopen(string $day, Staff $staff): void
    {
        $changed = DayCloseModel::query()->where('day', $day)->where('closed', true)->update(['closed' => false]);
        if ($changed === 0) {
            throw DomainFail::conflict('Hari ini belum ditutup.');
        }
        $this->audit->record('buka_hari', $day, $staff->id);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function history(): array
    {
        return DB::table('day_closes as d')->leftJoin('staff as st', 'st.id', '=', 'd.staff_id')
            ->orderByDesc('d.day')->limit(60)->get(['d.*', 'st.name as staff_name',
                DB::raw('COALESCE((SELECT SUM(l.actual - l.pos) FROM day_close_lines l WHERE l.day = d.day), d.cash_counted - d.cash_system + d.qris_counted - d.qris_system) AS diff')])
            ->map(fn (object $r): array => (array) $r)->all();
    }
}
