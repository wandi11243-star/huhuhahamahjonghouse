<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Exceptions\DomainFail;
use App\Models\DayClose as DayCloseModel;
use App\Models\Staff;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Tutup hari: hitung kas laci dan QRIS, bukukan selisih kas, kunci hari, dan buka kembali (pemilik).
 */
class DayClose
{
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

        $qris = (int) DB::table('payments')->where('method', 'qris')->where('voided', false)->where('business_day', $day)->sum('amount')
            + (int) DB::table('deposit_moves')->where('kind', 'topup')->where('method', 'qris')->where('business_day', $day)->sum('amount')
            + (int) DB::table('reservations')->where('dp_method', 'qris')->where('dp_status', '!=', 'tidak')->where('dp_day', $day)->sum('dp_amount');

        return [
            'day' => $day,
            'cash_system' => $this->journals->accountBalance(Acc::KAS, $day),
            'cash_moves' => $moves,
            'qris_system' => $qris,
            'running' => DB::table('table_sessions as ts')->join('venue_tables as t', 't.id', '=', 'ts.table_id')
                ->whereNull('ts.ended_at')->get(['t.name', 'ts.started_at'])->map(fn (object $r): array => (array) $r)->all(),
            'open_bills' => DB::table('bills as b')->leftJoin('table_sessions as ts', 'ts.id', '=', 'b.session_id')
                ->leftJoin('venue_tables as t', 't.id', '=', 'ts.table_id')->where('b.status', 'open')
                ->get(['b.id', DB::raw('COALESCE(t.name, b.label) as place'), 'b.total'])->map(fn (object $r): array => (array) $r)->all(),
            'open_shifts' => DB::table('shifts as sh')->join('staff as st', 'st.id', '=', 'sh.staff_id')
                ->whereNull('sh.closed_at')->get(['sh.*', 'st.name as staff_name'])->map(fn (object $r): array => (array) $r)->all(),
            'record' => DB::table('day_closes as d')->leftJoin('staff as st', 'st.id', '=', 'd.staff_id')
                ->where('d.day', $day)->first(['d.*', 'st.name as staff_name']),
            'venue' => $this->settings->get('venue_name'),
        ];
    }

    /**
     * Tutup hari. Selisih antara uang di laci dan kas menurut buku dibukukan ke akun Selisih kas.
     *
     * @return array<string, mixed>
     */
    public function close(string $day, int $cashCounted, int $qrisCounted, string $note, Staff $staff): array
    {
        if ($staff->role !== 'owner' && $day !== $this->settings->today()) {
            throw DomainFail::forbidden('Kasir hanya bisa menutup hari ini.');
        }

        DB::transaction(function () use ($day, $cashCounted, $qrisCounted, $note, $staff): void {
            $existing = DayCloseModel::query()->where('day', $day)->lockForUpdate()->first();
            if ($existing?->closed) {
                throw DomainFail::conflict('Hari ini sudah ditutup.');
            }

            $system = $this->journals->accountBalance(Acc::KAS, $day);
            $diff = $cashCounted - $system;
            if ($diff !== 0) {
                $this->journals->post(
                    $day,
                    'selisih_kas',
                    null,
                    "Selisih kas tutup hari {$day}",
                    $diff > 0
                        ? [[Acc::KAS, $diff, 0], [Acc::SELISIH_KAS, 0, $diff]]
                        : [[Acc::SELISIH_KAS, -$diff, 0], [Acc::KAS, 0, -$diff]],
                    $staff->id,
                );
            }

            DayCloseModel::query()->updateOrCreate(['day' => $day], [
                'cash_system' => $system,
                'cash_counted' => $cashCounted,
                'qris_system' => $this->preview($day)['qris_system'],
                'qris_counted' => $qrisCounted,
                'note' => mb_substr($note, 0, 255),
                'closed' => true,
                'staff_id' => $staff->id,
                'occurred_at' => now(),
            ]);
            $this->audit->record('tutup_hari', "{$day} selisih kas {$diff}", $staff->id);
        });

        return $this->preview($day);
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
            ->orderByDesc('d.day')->limit(60)->get(['d.*', 'st.name as staff_name'])
            ->map(fn (object $r): array => (array) $r)->all();
    }
}
