<?php

declare(strict_types=1);

use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    DB::table('products')->whereNotNull('stock')->update(['stock' => 50]);
    RateLimiter::clear('login');
});

function billWithItem(int $qty = 2): int
{
    $bill = (int) test()->postJson('/api/v1/pos/bills', ['label' => 'Tamu'])->assertCreated()->json('data.bill_id');
    $pid = (int) DB::table('products')->where('name', 'Air mineral')->value('id');
    test()->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $pid, 'qty' => $qty])->assertOk();

    return $bill;
}

function billTotal(int $bill): int
{
    return (int) DB::table('bills')->where('id', $bill)->value('total');
}

it('pays a bill with cash and posts a balanced journal', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = billWithItem();
    $total = billTotal($bill);

    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total]]])->assertOk();

    expect(DB::table('bills')->where('id', $bill)->value('status'))->toBe('paid');
    $lines = DB::table('journal_lines')->join('journals', 'journals.id', '=', 'journal_lines.journal_id')
        ->where('journals.ref_type', 'tagihan')->where('journals.ref_id', $bill);
    expect((int) (clone $lines)->sum('debit'))->toBe((int) (clone $lines)->sum('credit'));
});

it('rejects a payment that does not match the total and double payment', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = billWithItem();
    $total = billTotal($bill);

    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total - 1]]])->assertStatus(422);
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total]]])->assertOk();
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total]]])->assertStatus(409);
});

it('supports mixed payments', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = billWithItem();
    $total = billTotal($bill);

    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [
        ['method' => 'tunai', 'amount' => 1000],
        ['method' => 'qris', 'amount' => $total - 1000],
    ]])->assertOk();

    expect(DB::table('bills')->where('id', $bill)->value('method'))->toBe('campur');
});

it('pays with deposit only with the right PIN and enough balance', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $member = financeMember('Budi');
    $bill = billWithItem();
    $total = billTotal($bill);
    $pay = fn (string $pin) => $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [
        ['method' => 'deposit', 'amount' => $total, 'member_id' => $member->id, 'pin' => $pin],
    ]]);

    $pay('123456')->assertStatus(409);
    $this->postJson("/api/v1/pos/members/{$member->id}/topup", ['amount' => 500000, 'method' => 'tunai'])->assertCreated();
    $pay('000000')->assertStatus(401);
    $pay('123456')->assertOk();

    expect(DB::table('deposit_moves')->where('bill_id', $bill)->where('kind', 'bayar')->sum('amount'))->toEqual(-$total);
});

it('voids a paid bill and restores stock, deposit and points', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    $member = financeMember('Cici');
    $this->postJson("/api/v1/pos/members/{$member->id}/topup", ['amount' => 500000, 'method' => 'tunai'])->assertCreated();
    $bill = billWithItem();
    $this->postJson("/api/v1/pos/bills/{$bill}/member", ['member_id' => $member->id])->assertOk();
    $total = billTotal($bill);
    $pid = (int) DB::table('bill_items')->where('bill_id', $bill)->value('product_id');
    $stockBefore = (int) DB::table('products')->where('id', $pid)->value('stock');
    $pointsBefore = (int) DB::table('loyalty_moves')->where('member_id', $member->id)->sum('points');
    $balanceBefore = (int) DB::table('deposit_moves')->where('member_id', $member->id)->sum('amount');

    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [
        ['method' => 'deposit', 'amount' => $total, 'member_id' => $member->id, 'pin' => '123456'],
    ]])->assertOk();
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'x'])->assertStatus(422);
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'salah input'])->assertOk();

    expect(DB::table('bills')->where('id', $bill)->value('status'))->toBe('void')
        ->and((int) DB::table('products')->where('id', $pid)->value('stock'))->toBe($stockBefore + 2)
        ->and((int) DB::table('deposit_moves')->where('member_id', $member->id)->sum('amount'))->toBe($balanceBefore)
        ->and((int) DB::table('loyalty_moves')->where('member_id', $member->id)->sum('points'))->toBe($pointsBefore);
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'lagi'])->assertStatus(409);
});

it('lets only cashier roles pay or void', function (): void {
    financeActAs(financeStaff('floor', 'Lantai'));
    $bill = billWithItem();

    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => 1]]])->assertForbidden();
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'coba coba'])->assertForbidden();
});

it('builds the sales report for owners and limits cashiers to today', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = billWithItem();
    $total = billTotal($bill);
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total]]])->assertOk();
    $today = DB::table('bills')->where('id', $bill)->value('business_day');

    $report = $this->getJson("/api/v1/pos/report/sales?from={$today}&to={$today}")->assertOk()->json('data');
    expect($report['totals']['bills'])->toBe(1)
        ->and($report['totals']['total'])->toBe($total)
        ->and($report['by_method'][0]['method'])->toBe('tunai')
        ->and($report['items'][0]['name'])->toBe('Air mineral');
    $this->getJson('/api/v1/pos/report/sales?from=2020-01-01&to=2020-01-02')->assertForbidden();
    $this->getJson('/api/v1/pos/bills/history?day=2020-01-01')->assertForbidden();
    expect($this->getJson("/api/v1/pos/bills/history?day={$today}")->assertOk()->json('data.0.id'))->toBe($bill);

    financeActAs(financeStaff('owner', 'Bos'));
    $this->getJson('/api/v1/pos/report/sales?from=2020-01-01&to=2020-01-03')->assertOk()->assertJsonPath('data.days', 3);
});

it('shows who sat at the table and for how long', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->travelTo('2026-03-18 10:00:00');
    $table = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    $bill = (int) $this->postJson("/api/v1/pos/tables/{$table}/start")->assertCreated()->json('data.bill_id');
    $session = DB::table('bills')->where('id', $bill)->value('session_id');
    $ani = financeMember('Ani');
    $game = DB::table('games')->insertGetId(['table_id' => $table, 'session_id' => $session, 'status' => 'selesai', 'started_at' => '2026-03-18 10:00:00', 'ended_at' => '2026-03-18 12:00:00']);
    $void = DB::table('games')->insertGetId(['table_id' => $table, 'session_id' => $session, 'status' => 'batal', 'started_at' => '2026-03-18 10:00:00', 'ended_at' => '2026-03-18 10:05:00']);
    DB::table('game_seats')->insert([
        ['game_id' => $game, 'seat' => 0, 'member_id' => $ani->id, 'guest_name' => null, 'joined_at' => '2026-03-18 10:00:00', 'left_at' => null],
        ['game_id' => $game, 'seat' => 1, 'member_id' => null, 'guest_name' => 'Pak Tamu', 'joined_at' => '2026-03-18 10:30:00', 'left_at' => '2026-03-18 11:00:00'],
        ['game_id' => $void, 'seat' => 2, 'member_id' => null, 'guest_name' => 'Salah', 'joined_at' => '2026-03-18 10:00:00', 'left_at' => null],
    ]);

    $data = $this->getJson("/api/v1/pos/bills/{$bill}")->assertOk()->json('data');

    expect($data['sitters'])->toHaveCount(2)
        ->and($data['sitters'][0])->toMatchArray(['member_id' => $ani->id, 'name' => 'Ani'])
        ->and($data['sitters'][0]['left_at'])->toStartWith('2026-03-18 12:00:00')
        ->and($data['sitters'][1])->toMatchArray(['member_id' => null, 'name' => 'Pak Tamu'])
        ->and($data['sitters'][1]['left_at'])->toStartWith('2026-03-18 11:00:00')
        ->and(array_column($data['seated'], 'id'))->toBe([$ani->id])
        ->and($data['game'])->toBe(['id' => $game, 'hands' => 0]);
});

it('records each payer by name and gives points only to members', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $owner = financeMember('Ani');
    $other = financeMember('Budi');
    $bill = billWithItem(10);
    DB::table('bills')->where('id', $bill)->update(['member_id' => $owner->id]);
    $total = billTotal($bill);

    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [
        ['method' => 'qris', 'amount' => $total - 20000, 'payer_name' => 'Pak Tamu'],
        ['method' => 'tunai', 'amount' => 20000, 'payer_name' => 'Budi', 'member_id' => $other->id],
    ]])->assertOk();

    $rows = DB::table('payments')->where('bill_id', $bill)->orderBy('id')->get();
    expect($rows[0]->payer_name)->toBe('Pak Tamu')->and($rows[0]->member_id)->toBeNull()
        ->and($rows[1]->payer_name)->toBe('Budi')->and((int) $rows[1]->member_id)->toBe($other->id)
        ->and(DB::table('loyalty_moves')->where('member_id', $owner->id)->count())->toBe(0);
    $this->getJson("/api/v1/pos/bills/{$bill}")->assertOk()->assertJsonPath('data.payments.0.payer_name', 'Pak Tamu');
});

function journalBalance(int $bill, string $account): int
{
    return (int) DB::table('journal_lines as l')->join('journals as j', 'j.id', '=', 'l.journal_id')
        ->where('j.ref_id', $bill)->where('l.account', $account)->sum(DB::raw('l.debit - l.credit'));
}

it('lets one person pay a share while the table runs and settles the rest later', function (): void {
    $this->travelTo('2026-03-18 03:00:00');
    $ani = financeMember('Ani');
    financeActAs(financeStaff('kasir', 'Sari'));
    $table = (int) DB::table('venue_tables')->where('active', true)->orderBy('id')->value('id');
    $bill = (int) $this->postJson("/api/v1/pos/tables/{$table}/start")->assertCreated()->json('data.bill_id');
    $this->travelTo('2026-03-18 04:00:00');

    $body = ['paid_before' => 0, 'payments' => [['method' => 'tunai', 'amount' => 10000, 'cash_received' => 20000, 'payer_name' => 'Ani', 'member_id' => $ani->id]]];
    $this->postJson("/api/v1/pos/bills/{$bill}/prepay", $body)->assertOk()
        ->assertJsonPath('data.prepaid', 10000)->assertJsonPath('data.status', 'open');
    // Terkirim dua kali: yang kedua ditolak, bukan ditagih lagi.
    $this->postJson("/api/v1/pos/bills/{$bill}/prepay", $body)->assertStatus(409);
    expect(journalBalance($bill, '1-100'))->toBe(10000)->and(journalBalance($bill, '2-400'))->toBe(-10000);

    $this->travelTo('2026-03-18 06:00:00');
    $session = DB::table('bills')->where('id', $bill)->value('session_id');
    $this->postJson("/api/v1/pos/sessions/{$session}/stop")->assertOk();
    $total = billTotal($bill);
    expect($total)->toBeGreaterThan(10000);
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'qris', 'amount' => $total]]])->assertStatus(422);
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'qris', 'amount' => $total - 10000, 'payer_name' => 'Budi']]])->assertOk();

    expect(DB::table('bills')->where('id', $bill)->value('method'))->toBe('campur')
        ->and((int) DB::table('payments')->where('bill_id', $bill)->sum('amount'))->toBe($total)
        ->and(journalBalance($bill, '1-100'))->toBe(10000)
        ->and(journalBalance($bill, '2-400'))->toBe(0)
        ->and(journalBalance($bill, '4-100'))->toBe(-$total)
        ->and(DB::table('loyalty_moves')->where('member_id', $ani->id)->where('kind', 'belanja')->count())->toBe(1);

    // Batal tagihan lunas: semua akun kembali nol.
    financeActAs(financeStaff('owner', 'Bos'));
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'salah meja'])->assertOk();
    foreach (['1-100', '1-110', '2-400', '4-100'] as $account) {
        expect(journalBalance($bill, $account))->toBe(0);
    }
});

it('closes a bill that everyone already paid and rejects paying more than is left', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = billWithItem();
    $total = billTotal($bill);
    $pay = fn (int $amount, int $before) => $this->postJson("/api/v1/pos/bills/{$bill}/prepay", ['paid_before' => $before, 'payments' => [['method' => 'qris', 'amount' => $amount, 'payer_name' => 'Ani']]]);

    $pay($total + 1, 0)->assertStatus(422);
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => []])->assertStatus(422);
    $pay($total, 0)->assertOk();
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => []])->assertOk()->assertJsonPath('data.status', 'paid');
    $pay(1, $total)->assertStatus(409);
    expect(journalBalance($bill, '2-400'))->toBe(0)->and(journalBalance($bill, '1-110'))->toBe($total);
});

it('refunds an early payment with approval, also when an open bill is voided', function (): void {
    $member = financeMember('Ani');
    DB::table('deposit_moves')->insert(['member_id' => $member->id, 'kind' => 'topup', 'amount' => 50000, 'method' => 'tunai', 'business_day' => '2026-03-01', 'occurred_at' => now()]);
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = billWithItem(4);
    $share = intdiv(billTotal($bill), 2);
    $body = ['paid_before' => 0, 'payments' => [['method' => 'deposit', 'amount' => $share, 'payer_name' => 'Ani', 'member_id' => $member->id, 'pin' => '123456']]];
    $balance = fn (): int => (int) DB::table('deposit_moves')->where('member_id', $member->id)->sum('amount');

    $id = $this->postJson("/api/v1/pos/bills/{$bill}/prepay", $body)->assertOk()->json('data.payments.0.id');
    expect($balance())->toBe(50000 - $share);
    $this->postJson("/api/v1/pos/bills/{$bill}/prepay/{$id}/cancel")->assertStatus(403);

    financeActAs(financeStaff('owner', 'Bos'));
    $this->postJson("/api/v1/pos/bills/{$bill}/prepay/{$id}/cancel")->assertOk()->assertJsonPath('data.prepaid', 0);
    $this->postJson("/api/v1/pos/bills/{$bill}/prepay/{$id}/cancel")->assertStatus(409);
    expect($balance())->toBe(50000)->and(journalBalance($bill, '2-200'))->toBe(0);

    $this->postJson("/api/v1/pos/bills/{$bill}/prepay", $body)->assertOk();
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'tamu batal'])->assertOk();
    expect($balance())->toBe(50000)->and(journalBalance($bill, '2-200'))->toBe(0)->and(journalBalance($bill, '2-400'))->toBe(0);
});

it('remembers who sat when for the split, and only cashiers take money', function (): void {
    financeActAs(financeStaff('floor', 'Joko'));
    $bill = billWithItem();
    $split = ['people' => [['name' => 'Ani', 'memberId' => null, 'key' => null, 'edited' => true, 'spans' => [[1773800000000, null]]]], 'owners' => ['7' => 0], 'seen' => []];

    $this->postJson("/api/v1/pos/bills/{$bill}/split", ['split' => $split])->assertOk();
    $this->getJson("/api/v1/pos/bills/{$bill}")->assertJsonPath('data.split.people.0.spans.0', [1773800000000, null])->assertJsonPath('data.split.owners.7', 0);
    $this->postJson("/api/v1/pos/bills/{$bill}/prepay", ['paid_before' => 0, 'payments' => [['method' => 'tunai', 'amount' => 1, 'payer_name' => 'Ani']]])->assertStatus(403);
    $this->postJson("/api/v1/pos/bills/{$bill}/split", ['split' => null])->assertOk();
    $this->getJson("/api/v1/pos/bills/{$bill}")->assertJsonPath('data.split', null);
});
