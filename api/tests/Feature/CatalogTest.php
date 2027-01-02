<?php

declare(strict_types=1);

use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

it('lists the menu for any staff and restricts saving to the owner', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));

    $menu = $this->getJson('/api/v1/pos/products')->assertOk()->json('data');
    expect($menu['products'])->not->toBeEmpty()->and($menu['products'][0]['options'])->toBeArray();
    $this->postJson('/api/v1/pos/products', ['name' => 'Kopi', 'price' => 10000])->assertForbidden();
});

it('creates and edits a product with cleaned options', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));

    $this->postJson('/api/v1/pos/products', ['name' => 'K', 'price' => 10000])->assertStatus(422);
    $this->postJson('/api/v1/pos/products', ['name' => 'Es lemon', 'price' => 12000, 'category' => 'Baru', 'options' => [
        ['name' => 'Gula', 'required' => true, 'choices' => [['name' => 'Normal'], ['name' => 'Less', 'price' => 1000]]],
        ['name' => 'Kosong', 'choices' => []],
    ]])->assertOk();
    $p = DB::table('products')->where('name', 'Es lemon')->first();

    expect(json_decode($p->options, true))->toHaveCount(1)
        ->and((int) $p->stock)->toBe(0)
        ->and(DB::table('menu_categories')->where('name', 'Baru')->exists())->toBeTrue();
    $this->postJson('/api/v1/pos/products', ['id' => $p->id, 'name' => 'Es lemon', 'price' => 13000, 'active' => false])->assertOk();
    expect((int) DB::table('products')->where('id', $p->id)->value('price'))->toBe(13000);
    $this->postJson("/api/v1/pos/products/{$p->id}/soldout", ['sold_out' => true])->assertOk();
    expect((bool) DB::table('products')->where('id', $p->id)->value('sold_out'))->toBeTrue();
    $this->postJson('/api/v1/pos/products/99999/soldout', ['sold_out' => true])->assertNotFound();
});

it('changes the price of every product on the menu the way the screen sends it, neighbours included', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    $menu = $this->getJson('/api/v1/pos/products')->assertOk()->json('data.products');
    expect(array_filter($menu, fn (array $p): bool => $p['partner_id'] !== null))->not->toBeEmpty();

    foreach ($menu as $p) {
        $this->postJson('/api/v1/pos/products', [...$p, 'price' => $p['price'] + 500])->assertOk();
        $now = DB::table('products')->where('id', $p['id'])->first();
        expect((int) $now->price)->toBe($p['price'] + 500)->and($now->station)->toBe($p['station'])->and($now->partner_id)->toBe($p['partner_id']);
    }
    $this->postJson('/api/v1/pos/products', [...$menu[0], 'station' => 'gudang'])->assertStatus(422)
        ->assertJsonPath('error.message', 'Pilih tempat membuat: bar atau dapur.');
});

it('buys stock with a weighted cost and a balanced journal, then adjusts it', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $id = (int) DB::table('products')->where('name', 'Air mineral')->value('id');
    DB::table('products')->where('id', $id)->update(['stock' => 10, 'cost' => 2000]);

    $res = $this->postJson('/api/v1/pos/purchases', ['product_id' => $id, 'qty' => 10, 'total' => 40000, 'method' => 'tunai'])->assertCreated();
    expect($res->json('data.cost'))->toBe(3000)
        ->and((int) DB::table('products')->where('id', $id)->value('stock'))->toBe(20);
    $this->postJson('/api/v1/pos/purchases', ['product_id' => $id, 'qty' => 0, 'total' => 1])->assertStatus(422);

    $this->postJson("/api/v1/pos/products/{$id}/stock", ['qty' => -2, 'reason' => 'pecah'])->assertOk();
    $this->postJson("/api/v1/pos/products/{$id}/stock", ['qty' => 0, 'reason' => 'x'])->assertStatus(422);
    expect((int) DB::table('products')->where('id', $id)->value('stock'))->toBe(18)
        ->and((int) DB::table('journal_lines')->sum('debit'))->toBe((int) DB::table('journal_lines')->sum('credit'));
    $this->getJson('/api/v1/pos/purchases')->assertOk()->assertJsonCount(1, 'data');
    $this->postJson('/api/v1/pos/purchases', ['product_id' => $id, 'qty' => 1, 'total' => 5000, 'method' => null])->assertCreated();
});

it('settles a neighbour once and zeroes the balance', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    $this->postJson('/api/v1/pos/partners', ['name' => 'Bu Ani', 'commission_pct' => 10, 'phone' => '0812 3456 7890'])->assertOk();
    $this->postJson('/api/v1/pos/partners', ['name' => 'Bu Ani', 'phone' => '12345'])->assertStatus(422)
        ->assertJsonPath('error.message', 'Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890.');
    $partner = DB::table('partners')->where('name', 'Bu Ani')->first();
    expect($partner->phone)->toBe('6281234567890');

    $this->postJson("/api/v1/pos/partners/{$partner->id}/settle", [])->assertStatus(409);
    $product = $this->postJson('/api/v1/pos/products', ['name' => 'Nasi Bu Ani', 'price' => 20000, 'partner_id' => $partner->id])->assertOk();
    $pid = (int) DB::table('products')->where('name', 'Nasi Bu Ani')->value('id');
    $bill = (int) $this->postJson('/api/v1/pos/bills', ['label' => 'T'])->json('data.bill_id');
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $pid, 'qty' => 2, 'status' => 'siap'])->assertOk();
    DB::table('bill_items')->where('bill_id', $bill)->update(['status' => 'siap']);
    $total = (int) DB::table('bills')->where('id', $bill)->value('total');
    $this->postJson("/api/v1/pos/bills/{$bill}/pay", ['payments' => [['method' => 'tunai', 'amount' => $total]]])->assertOk();

    $overview = $this->getJson('/api/v1/pos/partners')->assertOk()->json('data.partners');
    expect(collect($overview)->firstWhere('id', $partner->id)['gross'])->toBe(40000);
    $this->postJson("/api/v1/pos/partners/{$partner->id}/settle", ['method' => 'tunai'])->assertOk();
    expect(collect($this->getJson('/api/v1/pos/partners')->json('data.partners'))->firstWhere('id', $partner->id)['gross'])->toBe(0)
        ->and((int) DB::table('partner_settlements')->value('paid'))->toBe(36000);
    $this->postJson("/api/v1/pos/partners/{$partner->id}/settle", [])->assertStatus(409);
});

it('changes only the price from the list and writes it to the audit log', function (): void {
    $id = (int) DB::table('products')->where('name', 'Air mineral')->value('id');
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson("/api/v1/pos/products/{$id}/price", ['price' => 7000])->assertForbidden();
    financeActAs(financeStaff('owner', 'Bos'));
    $this->postJson("/api/v1/pos/products/{$id}/price", ['price' => 0])->assertStatus(422);
    $this->postJson("/api/v1/pos/products/{$id}/price", ['price' => 7000])->assertOk();
    $this->postJson('/api/v1/pos/products/99999/price', ['price' => 7000])->assertNotFound();
    expect((int) DB::table('products')->where('id', $id)->value('price'))->toBe(7000)
        ->and(DB::table('audit_log')->where('action', 'ubah_harga')->exists())->toBeTrue();
});

it('cancels a wrong purchase: stock, cost and money go back, with approval', function (): void {
    $owner = financeStaff('owner', 'Bos');
    financeActAs(financeStaff('kasir', 'Sari'));
    $id = (int) DB::table('products')->where('name', 'Air mineral')->value('id');
    DB::table('products')->where('id', $id)->update(['stock' => 10, 'cost' => 2000]);
    $this->postJson('/api/v1/pos/purchases', ['product_id' => $id, 'qty' => 10, 'total' => 40000])->assertCreated();
    $purchase = (int) DB::table('purchases')->value('id');

    $this->postJson("/api/v1/pos/purchases/{$purchase}/void", ['reason' => 'Salah jumlah'])->assertForbidden();
    $ok = ['reason' => 'Salah jumlah', 'approval' => ['staff_id' => $owner->id, 'pin' => '111111']];
    DB::table('products')->where('id', $id)->update(['stock' => 4]);
    $this->postJson("/api/v1/pos/purchases/{$purchase}/void", $ok)->assertStatus(409);
    DB::table('products')->where('id', $id)->update(['stock' => 20]);
    $this->postJson("/api/v1/pos/purchases/{$purchase}/void", $ok)->assertOk();
    $this->postJson("/api/v1/pos/purchases/{$purchase}/void", $ok)->assertStatus(409);

    $p = DB::table('products')->where('id', $id)->first();
    expect((int) $p->stock)->toBe(10)->and((int) $p->cost)->toBe(2000)
        ->and((int) DB::table('journal_lines')->where('account', '1-100')->sum(DB::raw('debit - credit')))->toBe(0);
    $this->getJson('/api/v1/pos/purchases?per_page=1')->assertOk()->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.void_reason', 'Salah jumlah')->assertJsonPath('data.0.voided_name', 'Sari');
});
