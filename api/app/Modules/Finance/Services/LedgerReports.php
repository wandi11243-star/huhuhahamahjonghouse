<?php

declare(strict_types=1);

namespace App\Modules\Finance\Services;

use App\Exceptions\DomainFail;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Laporan dari buku besar: laba rugi, neraca, buku besar per akun, daftar jurnal, arus kas.
 */
class LedgerReports
{
    /** Akun bersaldo normal debit. */
    private const NORMAL_DEBIT = ['aset', 'beban'];

    /**
     * Saldo semua akun pada rentang hari usaha (null = tanpa batas).
     *
     * @return list<array{code: string, name: string, type: string, system: bool, active: bool, debit: int, credit: int, balance: int}>
     */
    public function balances(?string $from, ?string $to): array
    {
        $sub = DB::table('journal_lines as jl')->join('journals as j', 'j.id', '=', 'jl.journal_id')->select('jl.account', 'jl.debit', 'jl.credit');
        if ($from !== null) {
            $sub->where('j.business_day', '>=', $from);
        }
        if ($to !== null) {
            $sub->where('j.business_day', '<=', $to);
        }

        $rows = DB::table('accounts as a')
            ->leftJoinSub($sub, 'l', 'l.account', '=', 'a.code')
            ->groupBy('a.code', 'a.name', 'a.type', 'a.is_system', 'a.active')
            ->orderBy('a.code')
            ->selectRaw('a.code, a.name, a.type, a.is_system, a.active, COALESCE(SUM(l.debit),0) as debit, COALESCE(SUM(l.credit),0) as credit')
            ->get();

        $out = [];
        foreach ($rows as $r) {
            $debit = (int) $r->debit;
            $credit = (int) $r->credit;
            $out[] = [
                'code' => $r->code, 'name' => $r->name, 'type' => $r->type,
                'system' => (bool) $r->is_system, 'active' => (bool) $r->active,
                'debit' => $debit, 'credit' => $credit,
                'balance' => in_array($r->type, self::NORMAL_DEBIT, true) ? $debit - $credit : $credit - $debit,
            ];
        }

        return $out;
    }

    /**
     * @return array<string, mixed>
     */
    public function profitLoss(string $from, string $to): array
    {
        $rows = array_values(array_filter(
            $this->balances($from, $to),
            fn (array $r): bool => in_array($r['type'], ['pendapatan', 'beban'], true),
        ));
        $pick = fn (string $prefix): array => array_values(array_filter(
            $rows,
            fn (array $r): bool => str_starts_with($r['code'], $prefix) && ($r['debit'] || $r['credit'] || $r['active']),
        ));
        $sum = fn (array $list): int => (int) array_sum(array_column($list, 'balance'));

        $revenue = $pick('4-');
        $cogs = $pick('5-');
        $opex = $pick('6-');
        $r = $sum($revenue);
        $c = $sum($cogs);
        $o = $sum($opex);

        return [
            'from' => $from, 'to' => $to, 'revenue' => $revenue, 'cogs' => $cogs, 'opex' => $opex,
            'other_expenses' => $this->otherExpenses($from, $to),
            'total_revenue' => $r, 'total_cogs' => $c, 'gross' => $r - $c, 'total_opex' => $o, 'net' => $r - $c - $o,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function balanceSheet(string $to): array
    {
        $rows = $this->balances(null, $to);
        $of = fn (string $type): array => array_values(array_filter(
            $rows,
            fn (array $r): bool => $r['type'] === $type && ($r['debit'] || $r['credit'] || $r['system']),
        ));
        $sum = fn (array $list): int => (int) array_sum(array_column($list, 'balance'));

        $earnings = $sum($of('pendapatan')) - $sum($of('beban'));
        $assets = $of('aset');
        $liabilities = $of('kewajiban');
        $equity = $of('modal');
        $totalAssets = $sum($assets);
        $totalLiabilities = $sum($liabilities);
        $totalEquity = $sum($equity) + $earnings;

        $ledgerDeposit = 0;
        foreach ($rows as $r) {
            if ($r['code'] === Acc::DEPOSIT) {
                $ledgerDeposit = $r['balance'];
            }
        }

        return [
            'to' => $to, 'assets' => $assets, 'liabilities' => $liabilities, 'equity' => $equity, 'earnings' => $earnings,
            'total_assets' => $totalAssets, 'total_liabilities' => $totalLiabilities, 'total_equity' => $totalEquity,
            'balanced' => $totalAssets === $totalLiabilities + $totalEquity,
            'deposit_check' => ['ledger' => $ledgerDeposit, 'members' => (int) DB::table('deposit_moves')->sum('amount')],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function ledger(string $code, string $from, string $to): array
    {
        $account = DB::table('accounts')->where('code', $code)->first();
        if ($account === null) {
            throw DomainFail::notFound('Akun tidak ditemukan.');
        }
        $sign = in_array($account->type, self::NORMAL_DEBIT, true) ? 1 : -1;

        $opening = (int) DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', $code)->where('j.business_day', '<', $from)
            ->sum(DB::raw('l.debit - l.credit')) * $sign;

        $rows = DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', $code)->whereBetween('j.business_day', [$from, $to])
            ->orderBy('j.business_day')->orderBy('j.id')->limit(2000)
            ->get(['j.id as journal_id', 'j.business_day as day', 'j.occurred_at', 'j.ref_type', 'j.ref_id', 'j.memo', 'l.debit', 'l.credit']);

        $balance = $opening;
        $lines = [];
        foreach ($rows as $row) {
            $balance += ((int) $row->debit - (int) $row->credit) * $sign;
            $lines[] = [
                'journal_id' => (int) $row->journal_id, 'day' => $row->day, 'occurred_at' => $row->occurred_at,
                'ref_type' => $row->ref_type, 'ref_id' => $row->ref_id, 'memo' => $row->memo,
                'debit' => (int) $row->debit, 'credit' => (int) $row->credit, 'balance' => $balance,
            ];
        }

        return ['account' => $account, 'from' => $from, 'to' => $to, 'opening' => $opening, 'lines' => $lines, 'closing' => $balance];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function journals(string $from, string $to): array
    {
        $journals = DB::table('journals as j')->leftJoin('staff as st', 'st.id', '=', 'j.staff_id')
            ->whereBetween('j.business_day', [$from, $to])->orderByDesc('j.id')->limit(500)
            ->get(['j.*', 'st.name as staff_name']);
        if ($journals->isEmpty()) {
            return [];
        }
        $lines = DB::table('journal_lines as l')->join('accounts as a', 'a.code', '=', 'l.account')
            ->whereIn('l.journal_id', $journals->pluck('id'))->orderBy('l.id')
            ->get(['l.*', 'a.name'])->groupBy('journal_id');

        return $journals->map(fn (object $j): array => [
            ...(array) $j,
            'lines' => ($lines[$j->id] ?? collect())->map(fn (object $l): array => (array) $l)->values()->all(),
        ])->values()->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function cashflow(string $from, string $to): array
    {
        $rows = DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->whereIn('l.account', [Acc::KAS, Acc::BANK])->whereBetween('j.business_day', [$from, $to])
            ->groupBy('j.ref_type', 'l.account')
            ->selectRaw('j.ref_type, l.account, SUM(l.debit) as masuk, SUM(l.credit) as keluar')->get()
            ->map(fn (object $r): array => ['ref_type' => $r->ref_type, 'account' => $r->account, 'masuk' => (int) $r->masuk, 'keluar' => (int) $r->keluar])
            ->all();
        $opening = (int) DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->whereIn('l.account', [Acc::KAS, Acc::BANK])->where('j.business_day', '<', $from)
            ->sum(DB::raw('l.debit - l.credit'));

        return ['from' => $from, 'to' => $to, 'opening' => $opening, 'rows' => $rows];
    }

    /**
     * Rincian beban lain-lain per nama biaya, dari yang terbesar.
     *
     * @return list<array{name: string, balance: int}>
     */
    private function otherExpenses(string $from, string $to): array
    {
        $rows = DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
            ->where('l.account', Acc::BEBAN_LAIN)->whereBetween('j.business_day', [$from, $to])
            ->groupBy('j.memo')->selectRaw('j.memo, SUM(l.debit - l.credit) as balance')->get();

        $items = [];
        foreach ($rows as $row) {
            $name = Str::before(Str::after((string) $row->memo, CashBook::TYPES['biaya'].': '), CashBook::NAME_SEPARATOR);
            $key = mb_strtolower($name);
            $items[$key] ??= ['name' => $name, 'balance' => 0];
            $items[$key]['balance'] += (int) $row->balance;
        }
        usort($items, fn (array $a, array $b): int => $b['balance'] <=> $a['balance']);

        return array_values(array_filter($items, fn (array $item): bool => $item['balance'] !== 0));
    }
}
