<?php

declare(strict_types=1);

use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

/** Satu makanan titipan dan satu minuman sendiri dengan stok. */
function orderMenu(): array
{
    $food = DB::table('products')->whereNotNull('partner_id')->where('options', '[]')->orderBy('id')->first()
        ?? DB::table('products')->whereNotNull('partner_id')->orderBy('id')->first();
    DB::table('products')->where('id', $food->id)->update(['price' => 20000, 'options' => '[]']);
    DB::table('partners')->where('id', $food->partner_id)->update(['commission_pct' => 10]);
    $drink = DB::table('products')->where('name', 'Air mineral')->first();
    DB::table('products')->where('id', $drink->id)->update(['price' => 5000, 'cost' => 2000, 'stock' => 10, 'options' => '[]']);

    return [(int) $food->id, (int) $drink->id, (int) $food->partner_id];
}

function newOrder(array $items, string $name = 'Budi, sofa depan', string $type = 'sini'): int
{
    return (int) test()->postJson('/api/v1/pos/orders', ['name' => $name, 'type' => $type, 'items' => $items])->assertCreated()->json('data.bill_id');
}

function itemIds(int $bill): array
{
    return DB::table('bill_items')->where('bill_id', $bill)->orderBy('id')->pluck('id')->map(fn ($v): int => (int) $v)->all();
}

it('creates an order without a table in one go, numbered per day, and never an empty bill', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$food, $drink] = orderMenu();

    $this->postJson('/api/v1/pos/orders', ['name' => 'Budi', 'type' => 'sini', 'items' => []])->assertStatus(422);
    $this->postJson('/api/v1/pos/orders', ['name' => '', 'type' => 'sini', 'items' => [['product_id' => $food, 'qty' => 1]]])->assertStatus(422);
    $this->postJson('/api/v1/pos/orders', ['name' => 'Budi', 'type' => 'meja', 'items' => [['product_id' => $food, 'qty' => 1]]])->assertStatus(422);
    // Satu menu gagal (stok kurang): tidak ada tagihan yang tertinggal.
    $this->postJson('/api/v1/pos/orders', ['name' => 'Budi', 'type' => 'sini', 'items' => [['product_id' => $food, 'qty' => 1], ['product_id' => $drink, 'qty' => 99]]])->assertStatus(409);
    expect(DB::table('bills')->count())->toBe(0);

    $a = newOrder([['product_id' => $food, 'qty' => 2, 'note' => 'Pedas'], ['product_id' => $drink, 'qty' => 1]]);
    newOrder([['product_id' => $drink, 'qty' => 1]], 'Cici', 'bawa');
    $orders = $this->getJson('/api/v1/pos/tables')->assertOk()->json('data.orders');
    expect(array_column($orders, 'order_no'))->toBe([1, 2])
        ->and(array_column($orders, 'order_type'))->toBe(['sini', 'bawa'])
        ->and($orders[0])->toMatchArray(['id' => $a, 'label' => 'Budi, sofa depan', 'total' => 45000, 'items' => 3, 'waiting' => 3, 'unsent' => 1])
        ->and((int) DB::table('products')->where('id', $drink)->value('stock'))->toBe(8);
    $row = collect($this->getJson('/api/v1/pos/orders')->assertOk()->json('data.rows'))->firstWhere('bill_id', $a);
    expect($row['order_no'])->toBe(1)->and($row['session_id'])->toBeNull()->and($row['place'])->toBe('Budi, sofa depan');

    $this->travel(1)->days();
    financeActAs(financeStaff('kasir', 'Dewi'));
    newOrder([['product_id' => $drink, 'qty' => 1]], 'Dodi');
    expect((int) DB::table('bills')->orderByDesc('id')->value('order_no'))->toBe(1);
});

it('marks a neighbour order as sent, then protects it from silent changes', function (): void {
    financeActAs(financeStaff('floor', 'Joko'));
    [$food, $drink] = orderMenu();
    $bill = newOrder([['product_id' => $food, 'qty' => 1], ['product_id' => $drink, 'qty' => 1]]);
    [$foodItem, $drinkItem] = itemIds($bill);

    $this->postJson('/api/v1/pos/orders/sent', ['ids' => [$foodItem, $drinkItem], 'sent' => true])->assertOk();
    expect(DB::table('bill_items')->where('id', $foodItem)->value('sent_at'))->not->toBeNull()
        ->and(DB::table('bill_items')->where('id', $drinkItem)->value('sent_at'))->toBeNull();

    // Tambahan setelah WA terkirim menjadi pesanan baru, bukan menambah baris yang sudah dikirim.
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $food, 'qty' => 1])->assertOk();
    expect(itemIds($bill))->toHaveCount(3)->and((int) DB::table('bill_items')->where('id', $foodItem)->value('qty'))->toBe(1);
    $this->postJson("/api/v1/pos/bills/{$bill}/items/{$foodItem}/qty", ['delta' => 1])->assertStatus(409);
    $this->postJson("/api/v1/pos/bills/{$bill}/items/{$foodItem}/qty", ['delta' => -1])->assertStatus(409);

    $this->postJson('/api/v1/pos/orders/sent', ['ids' => [$foodItem], 'sent' => false])->assertOk();
    expect(DB::table('bill_items')->where('id', $foodItem)->value('sent_at'))->toBeNull();
});

it('removes an order that was never made from the bill and from the neighbour recap', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$food, $drink, $partner] = orderMenu();
    $bill = newOrder([['product_id' => $food, 'qty' => 2], ['product_id' => $drink, 'qty' => 3]]);
    [$foodItem, $drinkItem] = itemIds($bill);

    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem]])->assertStatus(422);
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Vendor tutup'])->assertOk()->assertJsonPath('data.refund', 0);
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Vendor tutup'])->assertStatus(409);
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$drinkItem], 'reason' => 'Salah pesan'])->assertOk();
    expect((int) DB::table('bills')->where('id', $bill)->value('total'))->toBe(0)
        ->and((int) DB::table('products')->where('id', $drink)->value('stock'))->toBe(10);

    $second = newOrder([['product_id' => $food, 'qty' => 3]], 'Cici');
    [$kept] = itemIds($second);
    $this->postJson('/api/v1/pos/orders/status', ['ids' => [$kept], 'status' => 'diantar'])->assertOk();
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$kept], 'reason' => 'Salah pesan'])->assertStatus(409);

    $row = collect($this->getJson('/api/v1/pos/vendor/recap')->assertOk()->json('data.partners'))->firstWhere('id', $partner);
    expect($row)->toMatchArray(['gross' => 60000, 'commission' => 6000, 'payable' => 54000, 'unpaid' => 60000])
        ->and($row['counts'])->toBe(['belum' => 0, 'dikirim' => 0, 'diproses' => 0, 'diantar' => 1, 'dihapus' => 1])
        ->and($row['items'])->toHaveCount(1)->and($row['items'][0]['qty'])->toBe(3);
    $this->getJson("/api/v1/pos/vendor/orders?partner={$partner}&state=dihapus")->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.reason', 'Vendor tutup')->assertJsonPath('data.0.voided_by', 'Sari');
    $this->getJson("/api/v1/pos/vendor/orders?partner={$partner}")->assertOk()->assertJsonPath('meta.total', 2);
    $this->getJson('/api/v1/pos/vendor/orders?state=aneh')->assertStatus(422);
    $this->getJson('/api/v1/pos/vendor/recap?day=2020-01-01')->assertOk()->assertJsonPath('data.partners.0.gross', 0);
});

it('refunds a paid order with approval, keeps the books balanced, and survives voiding the bill later', function (): void {
    $owner = financeStaff('owner', 'Bos');
    financeActAs(financeStaff('kasir', 'Sari'));
    [$food, $drink, $partner] = orderMenu();
    $bill = newOrder([['product_id' => $food, 'qty' => 1], ['product_id' => $drink, 'qty' => 2]]);
    [$foodItem] = itemIds($bill);
    $total = (int) DB::table('bills')->where('id', $bill)->value('total');
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total]]])->assertOk();

    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Habis', 'method' => 'tunai'])->assertStatus(403);
    $approval = ['staff_id' => $owner->id, 'pin' => '111111'];
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Habis', 'approval' => $approval])->assertStatus(422);
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Habis', 'method' => 'deposit', 'approval' => $approval])->assertStatus(409);
    $refund = $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Habis', 'method' => 'tunai', 'approval' => $approval])->assertOk()->json('data.refund');

    $acc = fn (string $code): int => (int) DB::table('journal_lines')->where('account', $code)->sum(DB::raw('debit - credit'));
    expect($refund)->toBe(20000)
        ->and((int) DB::table('bills')->where('id', $bill)->value('total'))->toBe($total - $refund)
        ->and((int) DB::table('payments')->where('bill_id', $bill)->sum('amount'))->toBe($total - $refund)
        ->and($acc('1-100'))->toBe($total - $refund)->and($acc('2-100'))->toBe(0)->and($acc('4-300'))->toBe(0);
    $partners = $this->getJson('/api/v1/pos/vendor/recap')->json('data.partners');
    expect(collect($partners)->firstWhere('id', $partner)['payable'])->toBe(0);

    financeActAs($owner);
    $this->postJson("/api/v1/pos/bills/{$bill}/void", ['reason' => 'Batal semua'])->assertOk();
    expect($acc('1-100'))->toBe(0)->and($acc('4-200'))->toBe(0)->and($acc('5-100'))->toBe(0);
});

it('returns a deposit payment to the member and takes back the points, but never touches settled orders', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    [$food, $drink, $partner] = orderMenu();
    app(SettingsService::class)->set('points_per_rp', 1000);
    app(SettingsService::class)->set('points_on_partner', 1);
    $m = financeMember('Ani');
    $this->postJson("/api/v1/pos/members/{$m->id}/topup", ['amount' => 100000, 'method' => 'tunai'])->assertSuccessful();
    $wallet = app(WalletService::class);
    $start = $wallet->balanceOf($m->id);
    $bill = newOrder([['product_id' => $food, 'qty' => 1], ['product_id' => $drink, 'qty' => 2]]);
    [$foodItem] = itemIds($bill);
    $this->postJson("/api/v1/pos/bills/{$bill}/member", ['member_id' => $m->id])->assertOk();
    $total = (int) DB::table('bills')->where('id', $bill)->value('total');
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'deposit', 'amount' => $total, 'member_id' => $m->id, 'pin' => '123456']]])->assertOk();
    $points = $wallet->pointsOf($m->id);
    $refund = $this->postJson('/api/v1/pos/orders/remove', ['ids' => [$foodItem], 'reason' => 'Habis', 'method' => 'deposit'])->assertOk()->json('data.refund');
    expect($wallet->balanceOf($m->id))->toBe($start - $total + $refund)->and($wallet->pointsOf($m->id))->toBeLessThan($points);

    $paid = newOrder([['product_id' => $food, 'qty' => 1]], 'Cici');
    $sum = (int) DB::table('bills')->where('id', $paid)->value('total');
    $this->postJson("/api/v1/pos/bills/{$paid}/pay", ['payments' => [['method' => 'tunai', 'amount' => $sum]]])->assertOk();
    $this->postJson("/api/v1/pos/partners/{$partner}/settle", ['method' => 'tunai'])->assertOk();
    $this->postJson('/api/v1/pos/orders/remove', ['ids' => itemIds($paid), 'reason' => 'Habis', 'method' => 'tunai'])->assertStatus(409);
});
