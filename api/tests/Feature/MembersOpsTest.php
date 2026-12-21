<?php

declare(strict_types=1);

use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

it('registers, searches and looks up members from the cashier', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));

    $this->postJson('/api/v1/pos/members', ['name' => 'Dewi Lestari', 'nickname' => 'Dewi', 'phone' => '0812-5550-1111', 'pin' => '123456'])->assertStatus(422);
    $id = $this->postJson('/api/v1/pos/members', ['name' => 'Dewi Lestari', 'nickname' => 'Dewi', 'phone' => '0812-5550-1111', 'pin' => '123456', 'agreed' => true])
        ->assertCreated()->json('data.id');

    $list = $this->getJson('/api/v1/pos/members?q=Dewi')->assertOk()->json('data');
    expect($list)->toHaveCount(1)->and($list[0]['tier']['key'])->toBe('member');
    $code = DB::table('members')->where('id', $id)->value('member_code');
    $this->getJson("/api/v1/pos/members/lookup?code=https://huhuhaha.example/k/{$code}")->assertOk()->assertJsonPath('data.id', $id);
    $this->getJson('/api/v1/pos/members/lookup?code=ZZZZZZ')->assertNotFound();
    $this->getJson("/api/v1/pos/members/{$id}")->assertOk()->assertJsonPath('data.nickname', 'Dewi')->assertJsonStructure(['data' => ['moves', 'packs', 'rules']]);
});

it('buys an hour pack with a prepaid liability and bonus points', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $member = financeMember('Eko');
    $packId = DB::table('hour_packs')->insertGetId(['name' => 'Paket 5 jam', 'minutes' => 300, 'price' => 200000, 'bonus_points' => 20, 'active' => true]);

    $this->postJson("/api/v1/pos/members/{$member->id}/hours", ['pack_id' => $packId, 'method' => 'cash'])->assertStatus(422);
    $res = $this->postJson("/api/v1/pos/members/{$member->id}/hours", ['pack_id' => $packId, 'method' => 'tunai'])->assertCreated();

    expect($res->json('data.minutes'))->toBe(300)
        ->and((int) DB::table('loyalty_moves')->where('member_id', $member->id)->sum('points'))->toBe(20)
        ->and((int) DB::table('journal_lines')->sum('debit'))->toBe((int) DB::table('journal_lines')->sum('credit'));
});

it('redeems rewards for vouchers or hours and blocks money rewards', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    $member = financeMember('Fani');
    $this->postJson("/api/v1/pos/members/{$member->id}/points", ['points' => 500, 'note' => 'hadiah awal'])->assertOk();

    $this->postJson('/api/v1/pos/rewards', ['name' => 'Uang tunai 50 ribu', 'points' => 100, 'kind' => 'potongan', 'value' => 50000])->assertStatus(422);
    $this->postJson('/api/v1/pos/rewards', ['name' => 'Diskon 10rb', 'points' => 100, 'kind' => 'potongan', 'value' => 10000])->assertOk();
    $this->postJson('/api/v1/pos/rewards', ['name' => 'Main 1 jam', 'points' => 200, 'kind' => 'jam', 'minutes' => 60])->assertOk();
    $discount = (int) DB::table('rewards')->where('name', 'Diskon 10rb')->value('id');
    $hour = (int) DB::table('rewards')->where('name', 'Main 1 jam')->value('id');

    $voucher = $this->postJson("/api/v1/pos/members/{$member->id}/redeem", ['reward_id' => $discount])->assertOk()->json('data');
    expect($voucher['code'])->toStartWith('V')->and(DB::table('vouchers')->where('code', $voucher['code'])->value('status'))->toBe('aktif');
    $this->postJson("/api/v1/pos/members/{$member->id}/redeem", ['reward_id' => $hour])->assertOk();
    expect((int) DB::table('hour_moves')->where('member_id', $member->id)->sum('minutes'))->toBe(60)
        ->and((int) DB::table('loyalty_moves')->where('member_id', $member->id)->sum('points'))->toBe(200);
    $this->postJson("/api/v1/pos/members/{$member->id}/redeem", ['reward_id' => $hour])->assertOk();
    $this->postJson("/api/v1/pos/members/{$member->id}/redeem", ['reward_id' => $hour])->assertStatus(409);
    $this->getJson('/api/v1/pos/loyalty/summary')->assertOk()->assertJsonStructure(['data' => ['tiers', 'points', 'vouchers']]);
    $this->postJson("/api/v1/pos/members/{$member->id}/voucher", ['name' => 'Saldo gratis', 'kind' => 'potongan', 'value' => 1000])->assertStatus(422);
    $this->postJson("/api/v1/pos/members/{$member->id}/voucher", ['name' => 'Ganti rugi minuman', 'kind' => 'potongan', 'value' => 15000, 'days' => 7])->assertCreated();
});

it('books reservations without clashes and handles a down payment', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $table = (int) DB::table('venue_tables')->orderBy('id')->value('id');
    $body = ['name' => 'Pak Andi', 'table_id' => $table, 'date' => '2030-05-01', 'time' => '19:00', 'duration_min' => 120, 'pax' => 4];

    $this->postJson('/api/v1/pos/reservations', [...$body, 'duration_min' => 59])->assertUnprocessable();
    $this->postJson('/api/v1/pos/reservations', $body)->assertOk();
    $this->postJson('/api/v1/pos/reservations', [...$body, 'name' => 'Bu Rina', 'time' => '20:00'])->assertStatus(409);
    $this->postJson('/api/v1/pos/reservations', [...$body, 'name' => 'Bu Rina', 'time' => '21:00'])->assertOk();

    $list = $this->getJson('/api/v1/pos/reservations?day=2030-05-01')->assertOk()->json('data');
    expect($list)->toHaveCount(2);
    $id = (int) $list[0]['id'];
    $this->postJson("/api/v1/pos/reservations/{$id}/dp", ['amount' => 50000, 'method' => 'tunai'])->assertOk();
    $this->postJson("/api/v1/pos/reservations/{$id}/dp", ['amount' => 50000])->assertStatus(409);
    $this->postJson("/api/v1/pos/reservations/{$id}/dp", ['action' => 'hangus'])->assertOk();
    expect(DB::table('reservations')->where('id', $id)->value('dp_status'))->toBe('hangus')
        ->and((int) DB::table('journal_lines')->sum('debit'))->toBe((int) DB::table('journal_lines')->sum('credit'));
    $this->postJson("/api/v1/pos/reservations/{$id}/status", ['status' => 'oops'])->assertStatus(422);
});

it('does not reactivate a reservation whose table was booked by someone else', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $table = (int) DB::table('venue_tables')->orderBy('id')->value('id');
    $body = ['name' => 'Pak Andi', 'table_id' => $table, 'date' => '2030-05-01', 'time' => '19:00', 'duration_min' => 120];
    $this->postJson('/api/v1/pos/reservations', $body)->assertOk();
    $id = (int) DB::table('reservations')->value('id');
    $this->postJson("/api/v1/pos/reservations/{$id}/status", ['status' => 'batal'])->assertOk();
    $this->postJson('/api/v1/pos/reservations', [...$body, 'name' => 'Bu Rina'])->assertOk();

    $this->postJson("/api/v1/pos/reservations/{$id}/status", ['status' => 'aktif'])->assertStatus(409);
    expect(DB::table('reservations')->where('id', $id)->value('status'))->toBe('batal');
});

it('offers the reservation down payment only on the bill opened for that reservation', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$table, $other] = DB::table('venue_tables')->orderBy('id')->limit(2)->pluck('id')->all();
    $this->postJson('/api/v1/pos/reservations', ['name' => 'Pak Andi', 'date' => now('Asia/Jakarta')->format('Y-m-d'), 'time' => now('Asia/Jakarta')->format('H:i')])->assertOk();
    $id = (int) DB::table('reservations')->value('id');
    $this->postJson("/api/v1/pos/reservations/{$id}/dp", ['amount' => 20000, 'method' => 'tunai'])->assertOk();

    $bill = (int) $this->postJson("/api/v1/pos/tables/{$table}/start", ['reservation_id' => $id])->assertSuccessful()->json('data.bill_id');
    $stranger = (int) $this->postJson("/api/v1/pos/tables/{$other}/start", [])->assertSuccessful()->json('data.bill_id');
    expect(DB::table('reservations')->where('id', $id)->first(['status', 'table_id']))->toMatchObject(['status' => 'datang', 'table_id' => $table]);
    $this->getJson("/api/v1/pos/bills/{$bill}")->assertOk()->assertJsonPath('data.dp_available.0.dp_amount', 20000);
    $this->getJson("/api/v1/pos/bills/{$stranger}")->assertOk()->assertJsonPath('data.dp_available', []);

    foreach ([$bill, $stranger] as $b) {
        $this->postJson('/api/v1/pos/sessions/'.DB::table('bills')->where('id', $b)->value('session_id').'/stop')->assertOk();
    }
    $total = fn (int $b): int => (int) DB::table('bills')->where('id', $b)->value('total');
    $pay = fn (int $b): array => ['payments' => [['method' => 'dp', 'reservation_id' => $id], ['method' => 'tunai', 'amount' => $total($b) - 20000]]];
    $this->postJson("/api/v1/pos/bills/{$stranger}/pay", $pay($stranger))->assertStatus(409);
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", $pay($bill))->assertOk();

    expect(DB::table('reservations')->where('id', $id)->value('dp_status'))->toBe('dipakai')
        ->and((int) DB::table('journal_lines')->sum('debit'))->toBe((int) DB::table('journal_lines')->sum('credit'));
});

it('lets only the owner change settings and read the audit trail', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->getJson('/api/v1/pos/settings')->assertOk()->assertJsonPath('data.venue_name', 'Huhuhaha Mahjong House');
    $this->postJson('/api/v1/pos/settings', ['tax_pct' => 5])->assertForbidden();
    $this->getJson('/api/v1/pos/audit')->assertForbidden();

    financeActAs(financeStaff('owner', 'Bos'));
    $this->postJson('/api/v1/pos/settings', ['prize_1' => 'Rp 500.000'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['tax_pct' => 'abc'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['tax_pct' => 7, 'prize_1' => 'Piala bergilir', 'hack' => 'x'])->assertOk()->assertJsonPath('data.tax_pct', 7);
    expect(DB::table('settings')->where('name', 'hack')->exists())->toBeFalse();
    $this->getJson('/api/v1/pos/audit')->assertOk()->assertJsonPath('data.0.action', 'ubah_pengaturan');
});
