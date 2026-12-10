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
