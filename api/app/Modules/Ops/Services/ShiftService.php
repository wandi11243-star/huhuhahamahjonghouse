<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Exceptions\DomainFail;
use App\Modules\Finance\Services\Acc;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Shift kasir: modal laci di awal, hitung uang di akhir. Uang seharusnya dibaca dari jurnal kas.
 */
class ShiftService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @return array<string, mixed>
     */
    public function mine(int $staffId): array
    {
        $shift = DB::table('shifts')->where('staff_id', $staffId)->whereNull('closed_at')->first();
        if ($shift === null) {
            return ['open' => false];
        }
        $moves = $this->cashSince($shift->opened_at);

        return [
            'open' => true, 'shift' => $shift, 'expected' => (int) $shift->opening_cash + $moves, 'cash_moves' => $moves,
            'payments' => DB::table('payments')->where('shift_id', $shift->id)->where('voided', false)->groupBy('method')
                ->selectRaw('method, COUNT(*) AS n, SUM(amount) AS amount')->get()->all(),
        ];
    }

    public function open(int $staffId, int $openingCash): void
    {
        DB::transaction(function () use ($staffId, $openingCash): void {
            if (DB::table('shifts')->where('staff_id', $staffId)->whereNull('closed_at')->lockForUpdate()->exists()) {
                throw DomainFail::conflict('Shift kamu masih terbuka.');
            }
            $n = max(0, $openingCash);
            DB::table('shifts')->insert(['staff_id' => $staffId, 'opened_at' => now(), 'opening_cash' => $n]);
            $this->audit->record('buka_shift', "modal laci Rp{$n}", $staffId);
        });
    }

    /**
     * @return array{expected: int, counted: int, diff: int}
     */
    public function close(int $staffId, int $counted, string $note): array
    {
        return DB::transaction(function () use ($staffId, $counted, $note): array {
            $shift = DB::table('shifts')->where('staff_id', $staffId)->whereNull('closed_at')->lockForUpdate()->first()
                ?? throw DomainFail::conflict('Tidak ada shift yang terbuka.');
            $expected = (int) $shift->opening_cash + $this->cashSince($shift->opened_at);
            if ($counted !== $expected && mb_strlen(trim($note)) < 3) {
                throw new DomainFail('Ada selisih. Isi catatan dulu.', 422, 'validasi');
            }
            DB::table('shifts')->where('id', $shift->id)->update([
                'closed_at' => now(), 'expected_cash' => $expected, 'counted_cash' => $counted, 'closed_by' => $staffId, 'note' => mb_substr($note, 0, 255),
            ]);
            $this->audit->record('tutup_shift', "seharusnya Rp{$expected}, dihitung Rp{$counted}", $staffId);

            return ['expected' => $expected, 'counted' => $counted, 'diff' => $counted - $expected];
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function recent(): array
    {
        return DB::table('shifts as sh')->join('staff as st', 'st.id', '=', 'sh.staff_id')->orderByDesc('sh.id')->limit(60)
            ->get(['sh.*', 'st.name as staff_name'])->map(fn (object $r): array => (array) $r)->all();
    }

    private function cashSince(string $from): int
    {
        return (int) DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', Acc::KAS)->where('j.occurred_at', '>=', $from)->selectRaw('COALESCE(SUM(l.debit - l.credit), 0) AS v')->value('v');
    }
}
