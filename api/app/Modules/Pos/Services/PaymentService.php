<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Auth\PinGate;
use App\Exceptions\DomainFail;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\DB;

/**
 * Bayar tagihan: satu atau beberapa pembayaran (tunai, QRIS, transfer, EDC, deposit, paket jam, DP), PIN member
 * untuk saldo, jurnal, poin loyalty, dan penutupan panggilan tagihan.
 *
 * @phpstan-type PaymentInput array{method: string, amount?: int|null, member_id?: int|null, minutes?: int|null, reservation_id?: int|null, pin?: string|null, cash_received?: int|null}
 */
class PaymentService
{
    public const METHODS = ['tunai', 'qris', 'transfer', 'edc', 'deposit', 'dp', 'jam'];

    public function __construct(
        private readonly BillCalculator $calculator,
        private readonly BillJournal $billJournal,
        private readonly JournalService $journals,
        private readonly WalletService $wallet,
        private readonly SettingsService $settings,
        private readonly PinGate $pinGate,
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
        $list = $this->normalise($list, $b);

        $paid = array_sum(array_column($list, 'amount'));
        if ($paid !== (int) $b->total) {
            throw new DomainFail('Total pembayaran '.$this->rp($paid).' harus sama dengan tagihan '.$this->rp((int) $b->total).'.', 422, 'validasi');
        }

        // PIN member diperiksa di luar transaksi supaya hitungan salah-PIN tersimpan walau pembayaran ditolak.
        $perMember = $this->memberTotals($list);
        foreach ($perMember as $mid => $need) {
            $member = Member::query()->find($mid);
            if ($member === null || $member->blocked) {
                throw DomainFail::conflict('Member tidak ditemukan atau diblokir.');
            }
            $this->pinGate->verify($member, $need['pin'], "PIN {$member->nickname} salah.");
        }

        DB::transaction(function () use ($billId, $b, $list, $perMember, $day, $staff): void {
            // Kunci member lebih dulu (urut id) lalu cek saldo, supaya dua kasir tidak memakai saldo yang sama.
            $ids = array_keys($perMember);
            sort($ids);
            foreach ($ids as $mid) {
                $member = Member::query()->lockForUpdate()->findOrFail($mid);
                $need = $perMember[$mid];
                if ($need['rupiah'] > 0 && ($bal = $this->wallet->balanceOf($mid)) < $need['rupiah']) {
                    throw DomainFail::conflict("Saldo deposit {$member->nickname} tinggal ".$this->rp($bal).'.');
                }
                if ($need['minutes'] > 0 && ($h = $this->wallet->hoursOf($mid)['minutes']) < $need['minutes']) {
                    throw DomainFail::conflict("Saldo jam {$member->nickname} tinggal {$h} menit.");
                }
            }

            $methods = array_values(array_unique(array_column($list, 'method')));
            $cash = array_sum(array_map(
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
            $shiftId = DB::table('shifts')->where('staff_id', $staff->id)->whereNull('closed_at')->value('id');
            $at = now();
            foreach ($list as $p) {
                $fee = match ($p['method']) {
                    'qris' => Acc::mdrFee($p['amount'], $s),
                    'edc' => Acc::edcFee($p['amount'], $s),
                    default => 0,
                };
                DB::table('payments')->insert([
                    'bill_id' => $billId, 'method' => $p['method'], 'amount' => $p['amount'], 'fee' => $fee,
                    'member_id' => $p['member_id'] ?? $b->member_id,
                    'cash_received' => $p['method'] === 'tunai' ? ($p['cash_received'] ?? $p['amount']) : null,
                    'minutes' => $p['minutes'], 'reservation_id' => $p['reservation_id'],
                    'shift_id' => $shiftId, 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => $at,
                ]);
                if ($p['method'] === 'deposit') {
                    DB::table('deposit_moves')->insert([
                        'member_id' => $p['member_id'], 'kind' => 'bayar', 'amount' => -$p['amount'], 'bill_id' => $billId,
                        'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => $at,
                    ]);
                }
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
            $this->awardPoints($billId, $b, $list, $s, $staff, $at);

            if ($b->session_id !== null) {
                $tableId = DB::table('table_sessions')->where('id', $b->session_id)->value('table_id');
                DB::table('table_calls')->where('kind', 'tagihan')->whereNull('done_at')->where('table_id', $tableId)
                    ->update(['done_at' => $at, 'done_by' => $staff->id]);
            }
        });
    }

    /**
     * Rapikan input dan hitung nominal otomatis untuk paket jam dan DP.
     *
     * @param  list<PaymentInput>  $list
     * @return list<array{method: string, amount: int, member_id: int|null, minutes: int, reservation_id: int|null, pin: string|null, cash_received: int|null}>
     */
    private function normalise(array $list, object $b): array
    {
        $out = [];
        foreach ($list as $in) {
            $p = [
                'method' => $in['method'], 'amount' => (int) ($in['amount'] ?? 0), 'member_id' => $in['member_id'] ?? null,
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
                if ($r === null) {
                    throw DomainFail::conflict('DP reservasi tidak ditemukan atau sudah dipakai.');
                }
                $p['amount'] = min((int) $r->dp_amount, (int) $b->total);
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
     * @param  list<array{method: string, amount: int, member_id: int|null}>  $list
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
            $mid = $p['member_id'] ?? $b->member_id;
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

    private function rp(int $n): string
    {
        return number_format($n, 0, ',', '.');
    }
}
