<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Auth\PinGate;
use App\Auth\SupervisorApproval;
use App\Exceptions\DomainFail;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Bayar tagihan: satu atau beberapa pembayaran (tunai, QRIS, transfer, EDC, deposit, paket jam, DP), PIN member
 * untuk saldo, jurnal, poin loyalty, dan penutupan panggilan tagihan.
 *
 * @phpstan-type PaymentInput array{method: string, amount?: int|null, member_id?: int|null, payer_name?: string|null, minutes?: int|null, reservation_id?: int|null, pin?: string|null, cash_received?: int|null}
 */
class PaymentService
{
    public const METHODS = ['tunai', 'qris', 'transfer', 'edc', 'deposit', 'dp', 'jam'];

    /** Jenis jurnal bayar duluan. Pembatalannya memakai jenis yang sama supaya saldonya nol. */
    public const ADVANCE = 'bayar_duluan';

    public function __construct(
        private readonly BillCalculator $calculator,
        private readonly BillJournal $billJournal,
        private readonly JournalService $journals,
        private readonly WalletService $wallet,
        private readonly SettingsService $settings,
        private readonly PinGate $pinGate,
        private readonly SupervisorApproval $approval,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  list<PaymentInput>  $list
     */
    public function pay(int $billId, array $list, Staff $staff): void
    {
        $day = $this->journals->assertOpen();
        $bill0 = DB::table('bills')->where('id', $billId)->first();
        if ($bill0 === null) {
            throw DomainFail::notFound('Tagihan tidak ditemukan.');
        }
        if ($bill0->status !== 'open') {
            throw DomainFail::conflict('Tagihan ini sudah ditutup.');
        }
        if ($bill0->session_id !== null && DB::table('table_sessions')->where('id', $bill0->session_id)->value('ended_at') === null) {
            throw DomainFail::conflict('Akhiri waktu meja dulu sebelum bayar.');
        }
        if (DB::table('bill_items')->where('bill_id', $billId)->where('status', 'menunggu')->where('voided', false)->exists()) {
            throw DomainFail::conflict('Ada pesanan dari HP tamu yang belum dikonfirmasi. Terima atau tolak dulu.');
        }

        $this->calculator->recalc($billId);
        $b = DB::table('bills')->where('id', $billId)->first();
        $prepaid = (int) $this->advances($billId)->sum('amount');
        $due = (int) $b->total - $prepaid;
        $list = $this->normalise($list, $b, $due);

        $paid = array_sum(array_column($list, 'amount'));
        if ($due < 0) {
            throw DomainFail::conflict('Sudah dibayar duluan '.$this->rp($prepaid).', lebih dari tagihan '.$this->rp((int) $b->total).'. Kembalikan salah satu bayar duluan, lalu catat lagi dengan nominal yang benar.');
        }
        if ($paid !== $due) {
            throw new DomainFail('Total pembayaran '.$this->rp($paid).' harus sama dengan '.($prepaid > 0 ? 'sisa tagihan ' : 'tagihan ').$this->rp($due).'.', 422, 'validasi');
        }

        $perMember = $this->memberTotals($list);
        $this->verifyPins($perMember);

        DB::transaction(function () use ($billId, $b, $list, $perMember, $prepaid, $day, $staff): void {
            $this->lockBalances($perMember);

            DB::table('bills')->where('id', $billId)->lockForUpdate()->first();
            $advances = $this->advances($billId);
            if ((int) $advances->sum('amount') !== $prepaid) {
                throw DomainFail::conflict('Ada pembayaran baru di tagihan ini. Periksa lagi sisanya.');
            }
            $methods = array_values(array_unique([...$advances->pluck('method')->all(), ...array_column($list, 'method')]));
            $cash = (int) $advances->sum('cash_received') + array_sum(array_map(
                fn (array $p): int => $p['method'] === 'tunai' ? ($p['cash_received'] ?? $p['amount']) : 0,
                $list,
            ));
            $locked = DB::table('bills')->where('id', $billId)->where('status', 'open')->update([
                'status' => 'paid', 'paid_at' => now(), 'business_day' => $day, 'staff_id' => $staff->id,
                'method' => count($methods) === 1 ? $methods[0] : ($methods === [] ? 'gratis' : 'campur'),
                'cash_received' => $cash > 0 ? $cash : null,
            ]);
            if ($locked === 0) {
                throw DomainFail::conflict('Tagihan ini sudah dibayar.');
            }

            $s = $this->settings->all();
            $at = now();
            foreach ($list as $p) {
                $this->insertPayment($b, $p, $s, $day, $staff, false);
                if ($p['method'] === 'dp') {
                    DB::table('reservations')->where('id', $p['reservation_id'])->update(['dp_status' => 'dipakai']);
                }
            }

            foreach ($list as $p) {
                if ($p['method'] !== 'jam') {
                    continue;
                }
                $h = $this->wallet->hoursOf((int) $p['member_id']);
                $value = $h['minutes'] > 0 ? (int) round($h['value'] * $p['minutes'] / $h['minutes']) : 0;
                DB::table('hour_moves')->insert([
                    'member_id' => $p['member_id'], 'kind' => 'pakai', 'minutes' => -$p['minutes'], 'value' => -$value, 'bill_id' => $billId,
                    'note' => "Main tagihan #{$billId}", 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => $at,
                ]);
            }

            $this->billJournal->post($billId, $day);
            $early = $advances->map(fn (object $p): array => [
                'method' => (string) $p->method, 'amount' => (int) $p->amount, 'payer_name' => $p->payer_name,
                'member_id' => $p->member_id === null ? null : (int) $p->member_id,
            ])->all();
            $this->awardPoints($billId, $b, [...array_values($early), ...$list], $s, $staff, $at);

            if ($b->session_id !== null) {
                $tableId = DB::table('table_sessions')->where('id', $b->session_id)->value('table_id');
                DB::table('table_calls')->where('kind', 'tagihan')->whereNull('done_at')->where('table_id', $tableId)
                    ->update(['done_at' => $at, 'done_by' => $staff->id]);
            }
        });
    }

    /**
     * Bayar duluan: satu orang membayar bagiannya selagi tagihan masih terbuka, juga saat meja masih jalan.
     * Uangnya dicatat sebagai titipan dan baru menjadi penjualan ketika tagihan lunas.
     *
     * @param  list<PaymentInput>  $list
     * @param  int  $paidBefore  jumlah yang sudah dibayar menurut layar kasir; beda berarti layarnya basi atau tombolnya terkirim dua kali
     */
    public function prepay(int $billId, array $list, int $paidBefore, Staff $staff): void
    {
        $day = $this->journals->assertOpen();
        $this->calculator->recalc($billId);
        $b = DB::table('bills')->where('id', $billId)->first() ?? throw DomainFail::notFound('Tagihan tidak ditemukan.');
        $list = $this->normalise($list, $b, (int) $b->total);
        $perMember = $this->memberTotals($list);
        $this->verifyPins($perMember);

        DB::transaction(function () use ($billId, $list, $perMember, $paidBefore, $day, $staff): void {
            $this->lockBalances($perMember);
            $b = DB::table('bills')->where('id', $billId)->lockForUpdate()->first();
            if ($b === null || $b->status !== 'open') {
                throw DomainFail::conflict('Tagihan ini sudah ditutup.');
            }
            $prepaid = (int) $this->advances($billId)->sum('amount');
            if ($prepaid !== $paidBefore) {
                throw DomainFail::conflict('Pembayaran di tagihan ini sudah berubah. Periksa dulu siapa yang sudah bayar.');
            }
            $left = (int) $b->total + $this->liveAmount($b) - $prepaid;
            $amount = array_sum(array_column($list, 'amount'));
            if ($amount > $left) {
                throw new DomainFail('Sisa tagihan tinggal '.$this->rp(max(0, $left)).'.', 422, 'validasi');
            }

            $s = $this->settings->all();
            foreach ($list as $p) {
                $fee = $this->insertPayment($b, $p, $s, $day, $staff, true);
                $this->journalAdvance($billId, (string) $p['payer_name'], $p['method'], $p['amount'], $fee, $day, $staff, 1);
            }
        });
    }

    /**
     * Kembalikan uang yang dibayar duluan, misalnya salah orang atau salah nominal.
     *
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     */
    public function cancelPrepay(int $billId, int $paymentId, ?array $approval, Staff $staff): void
    {
        $this->approval->require($staff, $approval, 'Mengembalikan pembayaran');
        $day = $this->journals->assertOpen();

        DB::transaction(function () use ($billId, $paymentId, $day, $staff): void {
            $b = DB::table('bills')->where('id', $billId)->lockForUpdate()->first();
            $p = $this->advances($billId)->firstWhere('id', $paymentId);
            if ($b === null || $b->status !== 'open' || $p === null) {
                throw DomainFail::conflict('Pembayaran ini tidak bisa dikembalikan lagi.');
            }
            DB::table('payments')->where('id', $paymentId)->update(['voided' => true]);
            $this->journalAdvance($billId, (string) $p->payer_name, $p->method, (int) $p->amount, (int) $p->fee, $day, $staff, -1);
            if ($p->method === 'deposit') {
                DB::table('deposit_moves')->insert([
                    'member_id' => $p->member_id, 'kind' => 'batal', 'amount' => $p->amount, 'bill_id' => $billId,
                    'note' => 'Batal bayar duluan', 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
                ]);
            }
            $this->audit->record('batal_bayar_duluan', "#{$billId} {$p->payer_name} Rp{$p->amount} {$p->method}", $staff->id);
        });
    }

    /**
     * @return Collection<int, \stdClass>
     */
    private function advances(int $billId): Collection
    {
        // Dibaca dengan kunci supaya di dalam transaksi selalu melihat pembayaran terbaru.
        return DB::table('payments')->where('bill_id', $billId)->where('advance', true)->where('voided', false)->orderBy('id')->lockForUpdate()->get();
    }

    private function liveAmount(object $b): int
    {
        $ts = $b->session_id === null ? null : DB::table('table_sessions')->where('id', $b->session_id)->whereNull('ended_at')->first();

        return $ts === null ? 0 : (int) TablePricing::charge(
            ['mode' => $ts->mode, 'planned_min' => (int) $ts->planned_min, 'pricing' => $ts->pricing],
            CarbonImmutable::parse($ts->started_at, 'UTC'), CarbonImmutable::now('UTC'),
        )['amount'];
    }

    /**
     * @param  int  $sign  1 = uang masuk, -1 = dikembalikan
     */
    private function journalAdvance(int $billId, string $name, string $method, int $amount, int $fee, string $day, Staff $staff, int $sign): void
    {
        $this->journals->post($day, self::ADVANCE, $billId, ($sign > 0 ? 'Bayar duluan' : 'Batal bayar duluan')." tagihan #{$billId} {$name}", [
            [$method === 'deposit' ? Acc::DEPOSIT : Acc::cashAccount($method), $sign * ($amount - $fee), 0],
            [Acc::MDR, $sign * $fee, 0],
            [Acc::DP, 0, $sign * $amount],
        ], $staff->id);
    }

    /**
     * @param  array{method: string, amount: int, member_id: int|null, payer_name: string|null, minutes: int, reservation_id: int|null, cash_received: int|null, ...}  $p
     * @param  array<string, int|float|string>  $s
     * @return int biaya bank
     */
    private function insertPayment(object $b, array $p, array $s, string $day, Staff $staff, bool $advance): int
    {
        $fee = match ($p['method']) {
            'qris' => Acc::mdrFee($p['amount'], $s),
            'edc' => Acc::edcFee($p['amount'], $s),
            default => 0,
        };
        DB::table('payments')->insert([
            'bill_id' => $b->id, 'method' => $p['method'], 'amount' => $p['amount'], 'fee' => $fee,
            'member_id' => $this->payerId($p, $b), 'payer_name' => $p['payer_name'],
            'cash_received' => $p['method'] === 'tunai' ? ($p['cash_received'] ?? $p['amount']) : null,
            'minutes' => $p['minutes'], 'reservation_id' => $p['reservation_id'], 'advance' => $advance,
            'shift_id' => DB::table('shifts')->where('staff_id', $staff->id)->whereNull('closed_at')->value('id'),
            'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
        ]);
        if ($p['method'] === 'deposit') {
            DB::table('deposit_moves')->insert([
                'member_id' => $p['member_id'], 'kind' => 'bayar', 'amount' => -$p['amount'], 'bill_id' => $b->id,
                'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
        }

        return $fee;
    }

    /**
     * PIN member diperiksa di luar transaksi supaya hitungan salah-PIN tersimpan walau pembayaran ditolak.
     *
     * @param  array<int, array{rupiah: int, minutes: int, pin: string|null}>  $perMember
     */
    private function verifyPins(array $perMember): void
    {
        foreach ($perMember as $mid => $need) {
            $member = Member::query()->find($mid);
            if ($member === null || $member->blocked) {
                throw DomainFail::conflict('Member tidak ditemukan atau diblokir.');
            }
            $this->pinGate->verify($member, $need['pin'], "PIN {$member->nickname} salah.");
        }
    }

    /**
     * Kunci member (urut id) lalu cek saldo, supaya dua kasir tidak memakai saldo yang sama.
     *
     * @param  array<int, array{rupiah: int, minutes: int, pin: string|null}>  $perMember
     */
    private function lockBalances(array $perMember): void
    {
        ksort($perMember);
        foreach ($perMember as $mid => $need) {
            $member = Member::query()->lockForUpdate()->findOrFail($mid);
            if ($need['rupiah'] > 0 && ($bal = $this->wallet->balanceOf($mid)) < $need['rupiah']) {
                throw DomainFail::conflict("Saldo deposit {$member->nickname} tinggal ".$this->rp($bal).'.');
            }
            if ($need['minutes'] > 0 && ($h = $this->wallet->hoursOf($mid)['minutes']) < $need['minutes']) {
                throw DomainFail::conflict("Saldo jam {$member->nickname} tinggal {$h} menit.");
            }
        }
    }

    /**
     * Rapikan input dan hitung nominal otomatis untuk paket jam dan DP.
     *
     * @param  list<PaymentInput>  $list
     * @return list<array{method: string, amount: int, member_id: int|null, payer_name: string|null, minutes: int, reservation_id: int|null, pin: string|null, cash_received: int|null}>
     */
    private function normalise(array $list, object $b, int $due): array
    {
        $out = [];
        foreach ($list as $in) {
            $p = [
                'method' => $in['method'], 'amount' => (int) ($in['amount'] ?? 0), 'member_id' => $in['member_id'] ?? null,
                'payer_name' => trim((string) ($in['payer_name'] ?? '')) ?: null,
                'minutes' => (int) ($in['minutes'] ?? 0), 'reservation_id' => $in['reservation_id'] ?? null,
                'pin' => $in['pin'] ?? null, 'cash_received' => $in['cash_received'] ?? null,
            ];
            if (! in_array($p['method'], self::METHODS, true)) {
                throw new DomainFail('Pilih cara bayar.', 422, 'validasi');
            }
            if ($p['method'] === 'jam') {
                if ((int) $b->table_minutes === 0) {
                    throw DomainFail::conflict('Paket jam hanya untuk sewa meja.');
                }
                if ($p['minutes'] <= 0 || $p['minutes'] > (int) $b->table_minutes) {
                    throw new DomainFail("Menit paket jam 1 sampai {$b->table_minutes}.", 422, 'validasi');
                }
                $p['amount'] = min((int) $b->total, (int) round($b->table_amount * $p['minutes'] / $b->table_minutes));
            }
            if ($p['method'] === 'dp') {
                $r = DB::table('reservations')->where('id', $p['reservation_id'])->where('dp_status', 'dibayar')->first();
                if ($r === null || (int) $r->id !== (int) $b->reservation_id) {
                    throw DomainFail::conflict('DP reservasi tidak ditemukan atau sudah dipakai.');
                }
                $p['amount'] = min((int) $r->dp_amount, $due);
            }
            if ($p['amount'] <= 0) {
                throw new DomainFail('Nominal pembayaran harus lebih dari 0.', 422, 'validasi');
            }
            if ($p['method'] === 'tunai' && $p['cash_received'] !== null && $p['cash_received'] < $p['amount']) {
                throw new DomainFail('Uang tunai diterima kurang dari nominal.', 422, 'validasi');
            }
            $out[] = $p;
        }

        return $out;
    }

    /**
     * Total saldo yang dipakai per member (rupiah dan menit) beserta PIN-nya.
     *
     * @param  list<array{method: string, amount: int, member_id: int|null, minutes: int, pin: string|null}>  $list
     * @return array<int, array{rupiah: int, minutes: int, pin: string|null}>
     */
    private function memberTotals(array $list): array
    {
        $out = [];
        foreach ($list as $p) {
            if (! in_array($p['method'], ['deposit', 'jam'], true)) {
                continue;
            }
            if ($p['member_id'] === null) {
                throw new DomainFail('Pilih member pemilik saldo.', 422, 'validasi');
            }
            $out[$p['member_id']] ??= ['rupiah' => 0, 'minutes' => 0, 'pin' => $p['pin']];
            if ($p['method'] === 'deposit') {
                $out[$p['member_id']]['rupiah'] += $p['amount'];
            } else {
                $out[$p['member_id']]['minutes'] += $p['minutes'];
            }
            if ($p['pin'] !== null && $p['pin'] !== '') {
                $out[$p['member_id']]['pin'] = $p['pin'];
            }
        }

        return $out;
    }

    /**
     * Poin dari belanja, dibagi sesuai siapa yang membayar. Bayar pakai jam paket atau DP tidak dihitung dua kali.
     *
     * @param  list<array{method: string, amount: int, member_id: int|null, payer_name: string|null, ...}>  $list
     * @param  array<string, int|float|string>  $s
     */
    private function awardPoints(int $billId, object $b, array $list, array $s, Staff $staff, mixed $at): void
    {
        $perRp = (int) $s['points_per_rp'];
        if ($perRp <= 0 || (int) $b->total <= 0) {
            return;
        }
        $ratio = max(0, ((int) $b->total - ($s['points_on_partner'] ? 0 : (int) $b->partner_amount)) / (int) $b->total);
        $per = [];
        foreach ($list as $p) {
            $mid = $this->payerId($p, $b);
            if (! in_array($p['method'], ['jam', 'dp'], true) && $mid !== null) {
                $per[$mid] = ($per[$mid] ?? 0) + $p['amount'];
            }
        }
        foreach ($per as $mid => $amount) {
            $points = (int) floor($amount * $ratio / $perRp);
            if ($points > 0) {
                DB::table('loyalty_moves')->insert([
                    'member_id' => $mid, 'kind' => 'belanja', 'points' => $points, 'bill_id' => $billId,
                    'note' => "Belanja tagihan #{$billId}", 'staff_id' => $staff->id, 'occurred_at' => $at,
                ]);
            }
        }
    }

    /**
     * Member yang dicatat sebagai pembayar. Tanpa pilihan, dipakai member tagihan, kecuali pembayarnya orang lain yang disebut namanya.
     *
     * @param  array{member_id: int|null, payer_name: string|null, ...}  $p
     */
    private function payerId(array $p, object $b): ?int
    {
        if ($p['member_id'] !== null || $p['payer_name'] !== null) {
            return $p['member_id'];
        }

        return $b->member_id === null ? null : (int) $b->member_id;
    }

    private function rp(int $n): string
    {
        return number_format($n, 0, ',', '.');
    }
}
