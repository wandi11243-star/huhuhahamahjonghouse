<?php

declare(strict_types=1);

namespace App\Modules\Member\Services;

use App\Exceptions\DomainFail;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Deposit, poin loyalty, dan tier member. Semua saldo dihitung dari buku masing-masing (SUM), bukan dari
 * kolom saldo, supaya selalu bisa ditelusuri. Tidak ada transfer antarmember, dan memang tidak boleh ada.
 */
class WalletService
{
    public function __construct(
        private readonly JournalService $journals,
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    public function balanceOf(int $memberId): int
    {
        return (int) DB::table('deposit_moves')->where('member_id', $memberId)->sum('amount');
    }

    public function pointsOf(int $memberId): int
    {
        return (int) DB::table('loyalty_moves')->where('member_id', $memberId)->sum('points');
    }

    /**
     * Saldo paket jam: menit dan nilai rupiah yang masih tersisa.
     *
     * @return array{minutes: int, value: int}
     */
    public function hoursOf(int $memberId): array
    {
        $r = DB::table('hour_moves')->where('member_id', $memberId)->selectRaw('COALESCE(SUM(minutes),0) AS minutes, COALESCE(SUM(value),0) AS value')->first();

        return ['minutes' => (int) $r->minutes, 'value' => (int) $r->value];
    }

    /**
     * Ringkasan member untuk kasir: saldo, poin, tier, jam, voucher aktif.
     *
     * @return array<string, mixed>|null
     */
    public function brief(int $memberId): ?array
    {
        $m = DB::table('members')->where('id', $memberId)->first(['id', 'name', 'nickname', 'phone', 'member_code', 'avatar', 'blocked']);
        if ($m === null) {
            return null;
        }
        $vouchers = DB::table('vouchers')->where('member_id', $memberId)->where('status', 'aktif')
            ->where(fn (Builder $q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->get(['id', 'code', 'name', 'kind', 'value', 'minutes']);

        return [
            ...(array) $m,
            'balance' => $this->balanceOf($memberId),
            'points' => $this->pointsOf($memberId),
            'tier' => $this->tierFor($this->spendOf($memberId)),
            'hours' => $this->hoursOf($memberId)['minutes'],
            'vouchers' => $vouchers->map(fn (object $v): array => (array) $v)->all(),
        ];
    }

    /**
     * Pengeluaran member yang dihitung untuk tier (tagihan sah dalam jendela hari terakhir).
     */
    public function spendOf(int $memberId): int
    {
        $since = now()->subDays((int) $this->settings->get('tier_window_days', 90));

        return (int) DB::table('payments')->where('member_id', $memberId)->where('voided', false)
            ->where('occurred_at', '>=', $since)->sum('amount');
    }

    /**
     * Tier menurut total belanja: Member, Silver, Gold.
     *
     * @return array{key: string, name: string, disc: int, spend: int, next: array{name: string, need: int, disc: int}|null}
     */
    public function tierFor(int $spend): array
    {
        $s = $this->settings->all();
        $tiers = [
            ['key' => 'gold', 'name' => 'Gold', 'min' => (int) $s['tier_gold_spend'], 'disc' => (int) $s['tier_gold_disc']],
            ['key' => 'silver', 'name' => 'Silver', 'min' => (int) $s['tier_silver_spend'], 'disc' => (int) $s['tier_silver_disc']],
            ['key' => 'member', 'name' => 'Member', 'min' => 0, 'disc' => 0],
        ];
        $i = 0;
        foreach ($tiers as $k => $tier) {
            if ($spend >= $tier['min']) {
                $i = $k;
                break;
            }
        }
        $tier = $tiers[$i];
        $up = $i > 0 ? $tiers[$i - 1] : null;

        return [
            'key' => $tier['key'], 'name' => $tier['name'], 'disc' => $tier['disc'], 'spend' => $spend,
            'next' => $up === null ? null : ['name' => $up['name'], 'need' => $up['min'] - $spend, 'disc' => $up['disc']],
        ];
    }

    /**
     * Isi deposit di kasir. Isi besar mendapat bonus; saldo (termasuk bonus) tidak boleh melebihi batas.
     *
     * @return array{amount: int, bonus: int, balance: int, nickname: string, method: string}
     */
    public function topup(Member $member, int $amount, string $method, Staff $staff): array
    {
        return DB::transaction(function () use ($member, $amount, $method, $staff): array {
            $day = $this->journals->assertOpen();
            $s = $this->settings->all();
            $member = Member::query()->lockForUpdate()->findOrFail($member->id);
            if ($member->blocked) {
                throw DomainFail::notFound('Member tidak ditemukan atau diblokir.');
            }
            if ($amount < (int) $s['deposit_min_topup']) {
                throw new DomainFail('Isi deposit minimal '.$this->rp((int) $s['deposit_min_topup']).'.', 422, 'validasi');
            }

            $bonus = $amount >= (int) $s['deposit_bonus_from'] ? (int) round($amount * (float) $s['deposit_bonus_pct'] / 100) : 0;
            $balance = $this->balanceOf($member->id);
            if ($balance + $amount + $bonus > (int) $s['deposit_max']) {
                throw DomainFail::conflict('Saldo maksimal '.$this->rp((int) $s['deposit_max']).". Saldo {$member->nickname} sekarang ".$this->rp($balance).'.');
            }

            $fee = $method === 'qris' ? Acc::mdrFee($amount, $s) : 0;
            $now = now();
            $base = ['member_id' => $member->id, 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => $now, 'note' => ''];
            DB::table('deposit_moves')->insert([
                [...$base, 'kind' => 'topup', 'amount' => $amount, 'method' => $method, 'fee' => $fee],
                ...($bonus > 0 ? [[...$base, 'kind' => 'bonus', 'amount' => $bonus, 'method' => null, 'fee' => 0]] : []),
            ]);

            $this->journals->post($day, 'topup', $member->id, "Isi deposit {$member->nickname}", [
                [Acc::cashAccount($method), $amount - $fee, 0],
                [Acc::MDR, $fee, 0],
                [Acc::PROMOSI, $bonus, 0],
                [Acc::DEPOSIT, 0, $amount + $bonus],
            ], $staff->id);
            $this->audit->record('isi_deposit', "{$member->nickname} Rp{$amount} bonus {$bonus} {$method}", $staff->id);

            return ['amount' => $amount, 'bonus' => $bonus, 'balance' => $balance + $amount + $bonus, 'nickname' => $member->nickname, 'method' => $method];
        });
    }

    /**
     * Pengembalian deposit oleh pemilik (tunai atau bank).
     */
    public function refund(Member $member, int $amount, string $method, string $reason, Staff $staff): void
    {
        DB::transaction(function () use ($member, $amount, $method, $reason, $staff): void {
            $day = $this->journals->assertOpen();
            $member = Member::query()->lockForUpdate()->findOrFail($member->id);
            $balance = $this->balanceOf($member->id);
            if ($amount <= 0 || $amount > $balance) {
                throw new DomainFail('Nominal pengembalian 1 sampai '.$this->rp($balance).'.', 422, 'validasi');
            }
            $method = $method === 'bank' ? 'bank' : 'tunai';

            DB::table('deposit_moves')->insert([
                'member_id' => $member->id, 'kind' => 'refund', 'amount' => -$amount, 'method' => $method, 'fee' => 0,
                'note' => mb_substr($reason, 0, 255), 'business_day' => $day, 'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
            $this->journals->post($day, 'refund', $member->id, "Pengembalian deposit {$member->nickname}: {$reason}", [
                [Acc::DEPOSIT, $amount, 0],
                [Acc::cashAccount($method), 0, $amount],
            ], $staff->id);
            $this->audit->record('refund_deposit', "{$member->nickname} Rp{$amount}: {$reason}", $staff->id);
        });
    }

    /**
     * Koreksi poin loyalty oleh pemilik. Poin tidak boleh menjadi minus.
     */
    public function adjustPoints(Member $member, int $points, string $note, Staff $staff): void
    {
        DB::transaction(function () use ($member, $points, $note, $staff): void {
            $member = Member::query()->lockForUpdate()->findOrFail($member->id);
            if ($this->pointsOf($member->id) + $points < 0) {
                throw DomainFail::conflict('Poin tidak boleh minus.');
            }
            DB::table('loyalty_moves')->insert([
                'member_id' => $member->id, 'kind' => 'koreksi', 'points' => $points, 'note' => mb_substr($note, 0, 255),
                'staff_id' => $staff->id, 'occurred_at' => now(),
            ]);
            $this->audit->record('koreksi_poin', "{$member->id} {$points}: {$note}", $staff->id);
        });
    }

    private function rp(int $n): string
    {
        return number_format($n, 0, ',', '.');
    }
}
