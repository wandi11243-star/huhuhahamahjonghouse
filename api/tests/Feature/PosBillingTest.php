<?php

declare(strict_types=1);

use Database\Seeders\BaksoMasApitSeeder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    DB::table('products')->whereNotNull('stock')->update(['stock' => 50]);
    RateLimiter::clear('login');
});

function productId(string $name): int
{
    return (int) DB::table('products')->where('name', $name)->value('id');
}

function openTable(int $tableId = 1, array $body = []): int
{
    return (int) test()->postJson("/api/v1/pos/tables/{$tableId}/start", $body)->assertCreated()->json('data.bill_id');
}

it('requires a staff session for the tables board', function (): void {
    $this->getJson('/api/v1/pos/tables')->assertStatus(401);
});

it('lists the board with free and running tables', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    openTable(tid(1));

    $board = $this->getJson('/api/v1/pos/tables')->assertOk()->json('data');
    $running = collect($board['tables'])->firstWhere('id', tid(1));
    $free = collect($board['tables'])->firstWhere('id', tid(2));

    expect($running['session_id'])->not->toBeNull()
        ->and($running['charge']['mode'])->toBe('terbuka')
        ->and($running['rate_now'])->toBeInt()
        ->and($free['session_id'])->toBeNull()
        ->and($board['day_closed'])->toBeFalse();
});

it('opens a table once and refuses a second session', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    openTable(tid(1));

    $this->postJson('/api/v1/pos/tables/'.tid(1).'/start', [])->assertStatus(409);
    $this->postJson('/api/v1/pos/tables/'.tid(9999).'/start', [])->assertNotFound();
});

it('validates fixed-time and package sessions', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));

    $this->postJson('/api/v1/pos/tables/'.tid(1).'/start', ['mode' => 'jam', 'minutes' => 10])->assertStatus(422);
    $this->postJson('/api/v1/pos/tables/'.tid(1).'/start', ['mode' => 'paket'])->assertStatus(422);
    $bill = openTable(tid(1), ['mode' => 'jam', 'minutes' => 120]);

    $view = $this->getJson("/api/v1/pos/bills/{$bill}")->assertOk()->json('data');
    expect($view['live']['remaining_min'])->toBeGreaterThanOrEqual(119)
        ->and($view['mode'])->toBe('jam');
});

it('extends only timed sessions', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $open = openTable(tid(1));
    $timed = openTable(tid(2), ['mode' => 'jam', 'minutes' => 60]);
    $sessionOf = fn (int $bill): int => (int) DB::table('bills')->where('id', $bill)->value('session_id');

    $this->postJson('/api/v1/pos/sessions/'.$sessionOf($open).'/extend', ['minutes' => 30])->assertStatus(409);
    $this->postJson('/api/v1/pos/sessions/'.$sessionOf($timed).'/extend', ['minutes' => 0])->assertStatus(422);
    $this->postJson('/api/v1/pos/sessions/'.$sessionOf($timed).'/extend', ['minutes' => 30])->assertOk();

    expect((int) DB::table('table_sessions')->where('id', $sessionOf($timed))->value('planned_min'))->toBe(90);
});

it('moves a running session to a free table only', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    openTable(tid(1));
    openTable(tid(2));

    $this->postJson('/api/v1/pos/tables/'.tid(1).'/move', ['to' => tid(2)])->assertStatus(409);
    $this->postJson('/api/v1/pos/tables/'.tid(3).'/move', ['to' => tid(4)])->assertStatus(409);
    $this->postJson('/api/v1/pos/tables/'.tid(1).'/move', ['to' => tid(3)])->assertOk();

    expect(DB::table('table_sessions')->where('table_id', tid(3))->whereNull('ended_at')->exists())->toBeTrue();
});

it('builds a bill with options, partner food, manual items and stops the timer', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = openTable(tid(1));

    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Wedang jahe'), 'qty' => 4])->assertStatus(422);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Wedang jahe'), 'qty' => 4, 'options' => ['Gula' => ['Normal']]])->assertOk();
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Bakso urat'), 'qty' => 2, 'options' => ['Pedas' => ['Pedas']]])->assertOk();
    $this->postJson("/api/v1/pos/bills/{$bill}/custom", ['name' => 'Sewa kartu', 'price' => 5000])->assertOk();

    $session = (int) DB::table('bills')->where('id', $bill)->value('session_id');
    $this->postJson("/api/v1/pos/sessions/{$session}/stop")->assertOk()->assertJsonPath('data.bill_id', $bill);
    $this->postJson("/api/v1/pos/sessions/{$session}/stop")->assertStatus(409);

    $view = $this->getJson("/api/v1/pos/bills/{$bill}")->assertOk()->json('data');
    expect($view['self_amount'])->toBe(48000)
        ->and($view['partner_amount'])->toBe(40000)
        ->and($view['other_amount'])->toBe(5000)
        ->and($view['table_amount'])->toBeGreaterThanOrEqual(30000)
        ->and($view['total'])->toBe($view['table_amount'] + 48000 + 40000 + 5000)
        ->and($view['live'])->toBeNull()
        ->and((bool) DB::table('venue_tables')->where('id', tid(1))->value('needs_clean'))->toBeTrue();

    $this->postJson('/api/v1/pos/tables/'.tid(1).'/clean')->assertOk();
    expect((bool) DB::table('venue_tables')->where('id', tid(1))->value('needs_clean'))->toBeFalse();
});

it('merges identical items into one line and adds option prices', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = (int) $this->postJson('/api/v1/pos/bills', ['label' => 'Bawa pulang'])->assertCreated()->json('data.bill_id');
    $kopi = productId('Es kopi susu');
    $body = ['product_id' => $kopi, 'qty' => 1, 'options' => ['Gula aren' => ['Normal'], 'Tambahan' => ['Shot espresso']]];

    $this->postJson("/api/v1/pos/bills/{$bill}/items", $body)->assertOk();
    $view = $this->postJson("/api/v1/pos/bills/{$bill}/items", $body)->assertOk()->json('data');

    expect($view['items'])->toHaveCount(1)
        ->and($view['items'][0]['qty'])->toBe(2)
        ->and($view['items'][0]['price'])->toBe(21000)
        ->and($view['total'])->toBe(42000)
        ->and((int) DB::table('products')->where('id', $kopi)->value('stock'))->toBe(48);
});

it('rejects out-of-stock and sold-out products', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = (int) $this->postJson('/api/v1/pos/bills', [])->assertCreated()->json('data.bill_id');
    $air = productId('Air mineral');

    DB::table('products')->where('id', $air)->update(['stock' => 1]);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $air, 'qty' => 2])->assertStatus(409);
    DB::table('products')->where('id', $air)->update(['sold_out' => true]);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $air, 'qty' => 1])->assertStatus(409);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => 999999, 'qty' => 1])->assertNotFound();
});

it('changes quantity, returns stock and voids a line at zero', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = (int) $this->postJson('/api/v1/pos/bills', [])->assertCreated()->json('data.bill_id');
    $teh = productId('Es teh');
    $view = $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $teh, 'qty' => 2, 'options' => ['Manis' => ['Manis']]])->json('data');
    $item = $view['items'][0]['id'];

    $this->postJson("/api/v1/pos/bills/{$bill}/items/{$item}/qty", ['delta' => 1])->assertOk();
    expect((int) DB::table('products')->where('id', $teh)->value('stock'))->toBe(47);

    foreach ([1, 2, 3] as $_) {
        $view = $this->postJson("/api/v1/pos/bills/{$bill}/items/{$item}/qty", ['delta' => -1])->assertOk()->json('data');
    }
    expect($view['items'])->toBeEmpty()
        ->and($view['total'])->toBe(0)
        ->and((int) DB::table('products')->where('id', $teh)->value('stock'))->toBe(50);

    $this->postJson("/api/v1/pos/bills/{$bill}/items/{$item}/qty", ['delta' => 1])->assertNotFound();
    $this->postJson("/api/v1/pos/bills/{$bill}/items/{$item}/qty", ['delta' => 5])->assertStatus(422);
});

it('applies discounts with cashier limits, supervisor approval and owner override', function (): void {
    $cashier = financeStaff('kasir', 'Sari', '222222');
    $supervisor = financeStaff('kasir', 'Budi', '333333');
    $supervisor->update(['supervisor' => true]);
    $owner = financeStaff('owner', 'Pemilik');

    financeActAs($cashier, '222222');
    $bill = (int) $this->postJson('/api/v1/pos/bills', [])->assertCreated()->json('data.bill_id');
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Es kopi susu'), 'qty' => 2, 'options' => ['Gula aren' => ['Normal']]])->assertOk();

    // 10% (batas kasir) langsung boleh; 20% butuh supervisor; 60% hanya pemilik
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['percent' => 10])->assertOk()->assertJsonPath('data.total', 28800);
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['percent' => 20])->assertStatus(403);
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['percent' => 20, 'approval' => ['staff_id' => $supervisor->id, 'pin' => '000000']])->assertStatus(401);
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['percent' => 20, 'approval' => ['staff_id' => $supervisor->id, 'pin' => '333333']])
        ->assertOk()->assertJsonPath('data.total', 25600);
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['percent' => 60, 'approval' => ['staff_id' => $supervisor->id, 'pin' => '333333']])->assertStatus(403);

    financeActAs($owner);
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['amount' => 5000])->assertOk()->assertJsonPath('data.total', 27000);
    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['amount' => 0])->assertOk()->assertJsonPath('data.total', 32000);
});

it('keeps floor staff away from discounts but lets them add items', function (): void {
    financeActAs(financeStaff('floor', 'Lantai'));
    $bill = (int) $this->postJson('/api/v1/pos/bills', [])->assertCreated()->json('data.bill_id');

    $this->postJson("/api/v1/pos/bills/{$bill}/discount", ['percent' => 5])->assertForbidden();
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Es jeruk')])->assertOk();
});

it('applies the member tier discount automatically and refuses blocked members', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $member = financeMember('P0');
    $blocked = financeMember('P1');
    $blocked->update(['blocked' => true]);
    $bill = (int) $this->postJson('/api/v1/pos/bills', ['member_id' => $member->id])->assertCreated()->json('data.bill_id');

    DB::table('payments')->insert(['bill_id' => $bill, 'method' => 'tunai', 'amount' => 1200000, 'member_id' => $member->id, 'business_day' => now()->toDateString(), 'occurred_at' => now()]);
    $view = $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Es jeruk'), 'qty' => 2])->assertOk()->json('data');

    expect($view['adjustments'][0]['kind'])->toBe('tier')
        ->and($view['adjustments'][0]['amount'])->toBe(1200)
        ->and($view['total'])->toBe(22800)
        ->and($view['member']['tier']['key'])->toBe('silver');

    $this->postJson("/api/v1/pos/bills/{$bill}/member", ['member_id' => $blocked->id])->assertNotFound();
    $this->postJson("/api/v1/pos/bills/{$bill}/member", ['member_id' => null])->assertOk()->assertJsonPath('data.total', 24000);
});

it('refuses changes to a closed bill and updates labels', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = (int) $this->postJson('/api/v1/pos/bills', ['label' => 'Tamu'])->assertCreated()->json('data.bill_id');

    $this->postJson("/api/v1/pos/bills/{$bill}/label", ['label' => 'Meja luar', 'guest_name' => 'Pak Joko'])->assertOk()
        ->assertJsonPath('data.label', 'Meja luar')->assertJsonPath('data.guest_name', 'Pak Joko');

    DB::table('bills')->where('id', $bill)->update(['status' => 'paid']);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Es jeruk')])->assertStatus(409);
    $this->getJson('/api/v1/pos/bills/99999')->assertNotFound();
});

it('lets only the owner manage tables', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->getJson('/api/v1/pos/tables/admin')->assertForbidden();

    financeActAs(financeStaff('owner', 'Pemilik'));
    $this->getJson('/api/v1/pos/tables/admin')->assertOk()->assertJsonStructure(['data' => ['tables', 'types']]);
    $this->postJson('/api/v1/pos/tables/admin', ['name' => 'Meja 8', 'type_id' => typeId()])->assertOk();
    $this->postJson('/api/v1/pos/tables/admin', ['name' => 'X', 'type_id' => typeId()])->assertStatus(422);

    openTable(tid(1));
    $this->postJson('/api/v1/pos/tables/admin', ['id' => tid(1), 'name' => 'Meja 1', 'type_id' => typeId(), 'active' => false])->assertStatus(409);
    expect(DB::table('venue_tables')->where('name', 'Meja 8')->exists())->toBeTrue();
});

/**
 * Id meja ke-$n (urut tampilan). Auto-increment MySQL tidak ikut di-rollback antar tes, jadi id tidak bisa ditebak.
 */
it('loads the Bakso Mas Apit food menu with variant prices and hides the old samples', function (): void {
    $this->seed(BaksoMasApitSeeder::class);
    $this->seed(BaksoMasApitSeeder::class);

    $partner = (int) DB::table('partners')->where('name', 'Bakso Mas Apit')->value('id');
    $active = DB::table('products')->where('partner_id', $partner)->where('active', true);
    expect((clone $active)->count())->toBe(10)
        ->and((clone $active)->where('station', 'tetangga')->count())->toBe(10)
        ->and((bool) DB::table('products')->where('name', 'Bakso urat')->value('active'))->toBeFalse();

    financeActAs(financeStaff('kasir', 'Sari'));
    $bill = openTable(tid(1));
    $mieAyam = (int) DB::table('products')->where('partner_id', $partner)->where('name', 'Mie ayam')->value('id');
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $mieAyam, 'qty' => 1])->assertStatus(422);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => $mieAyam, 'qty' => 1, 'options' => ['Pilihan' => ['Bakso komplit']]])->assertOk();

    $item = DB::table('bill_items')->where('bill_id', $bill)->where('product_id', $mieAyam)->first();
    expect((int) $item->price)->toBe(24000)->and($item->station)->toBe('tetangga')->and($item->options)->toBe('Bakso komplit');
});

it('loads the Bakso Mas Apit menu once through the migration without overwriting owner edits', function (): void {
    $migration = require database_path('migrations/2026_12_15_000010_load_bakso_mas_apit_menu.php');
    financeStaff('owner', 'Bos');

    $migration->up();
    $partner = (int) DB::table('partners')->where('name', 'Bakso Mas Apit')->value('id');
    expect(DB::table('products')->where('partner_id', $partner)->where('active', true)->count())->toBe(10);

    DB::table('products')->where('partner_id', $partner)->where('name', 'Miso')->update(['price' => 15000]);
    $migration->up();
    expect((int) DB::table('products')->where('partner_id', $partner)->where('name', 'Miso')->value('price'))->toBe(15000);
});

it('raises every Bakso Mas Apit base price by Rp1.000 once, inactive items too, and leaves other menus alone', function (): void {
    $raise = require database_path('migrations/2026_12_17_000010_raise_bakso_mas_apit_prices.php');
    financeStaff('owner', 'Bos');
    $partner = (int) DB::table('partners')->where('name', 'Bakso Mas Apit')->value('id');
    $tok = DB::table('products')->insertGetId(['name' => 'Bakso tok', 'category' => 'Bakso', 'price' => 13000, 'cost' => 0, 'partner_id' => $partner, 'station' => 'tetangga', 'active' => true]);
    $urat = (int) DB::table('products')->where('partner_id', $partner)->where('name', 'Bakso urat')->value('id');
    DB::table('products')->where('id', $urat)->update(['price' => 20000, 'active' => false]);
    $other = (int) DB::table('products')->where('partner_id', '!=', $partner)->orWhereNull('partner_id')->value('id');
    $otherPrice = (int) DB::table('products')->where('id', $other)->value('price');

    $raise->up();

    expect((int) DB::table('products')->where('id', $tok)->value('price'))->toBe(14000)
        ->and((int) DB::table('products')->where('id', $urat)->value('price'))->toBe(21000)
        ->and((int) DB::table('products')->where('id', $other)->value('price'))->toBe($otherPrice);
});

it('keeps only the Bakso Mas Apit menu and hides what history still needs', function (): void {
    $load = require database_path('migrations/2026_12_15_000010_load_bakso_mas_apit_menu.php');
    $trim = require database_path('migrations/2026_12_15_000020_keep_only_bakso_mas_apit_menu.php');
    financeActAs(financeStaff('owner', 'Bos'));
    $bill = openTable(tid(1));
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Kebab ayam'), 'qty' => 1])->assertOk();

    $load->up();
    $trim->up();

    $menu = $this->getJson('/api/v1/pos/products')->assertOk()->json('data');
    expect(collect($menu['products'])->pluck('partner_name')->unique()->values()->all())->toBe(['Bakso Mas Apit'])
        ->and(count($menu['products']))->toBe(10)
        ->and(DB::table('products')->where('name', 'Es teh')->exists())->toBeFalse()
        ->and((bool) DB::table('products')->where('name', 'Kebab ayam')->value('active'))->toBeFalse()
        ->and((bool) DB::table('rewards')->where('name', 'Gratis wedang jahe')->value('active'))->toBeFalse()
        ->and(DB::table('partners')->where('name', 'Ajo Nasgor')->exists())->toBeFalse()
        ->and((bool) DB::table('partners')->where('name', 'Kebab')->value('active'))->toBeFalse()
        ->and(collect($menu['categories'])->pluck('name')->sort()->values()->all())->toBe(['Bakso', 'Mie ayam', 'Miso & soto', 'Pangsit', 'Tahu isi']);

    $partners = collect($this->getJson('/api/v1/pos/partners')->assertOk()->json('data.partners'))->pluck('name')->all();
    expect($partners)->toBe(['Bakso Mas Apit']);
});

it('clears practice games and money but keeps members, menu and settings', function (): void {
    $reset = require database_path('migrations/2026_12_15_000030_reset_games_and_money.php');
    financeActAs(financeStaff('owner', 'Bos'));
    $member = financeMember('Rina');
    $table = tid(1);
    $bill = openTable($table);
    $this->postJson("/api/v1/pos/bills/{$bill}/items", ['product_id' => productId('Kebab ayam'), 'qty' => 1])->assertOk();
    $game = $this->postJson("/api/v1/pos/tables/{$table}/game")->assertOk()->json('data.id');
    $this->postJson("/api/v1/pos/games/{$game}/seat", ['seat' => 0, 'member_id' => $member->id])->assertOk();
    $this->postJson("/api/v1/pos/games/{$game}/seat", ['seat' => 1, 'guest_name' => 'Tamu'])->assertOk();
    $this->postJson("/api/v1/pos/games/{$game}/hand", ['kind' => 'seri'])->assertOk();
    DB::table('loyalty_moves')->insert(['member_id' => $member->id, 'points' => 50, 'kind' => 'koreksi', 'occurred_at' => now()]);
    expect(DB::table('hand_scores')->count())->toBeGreaterThan(0);

    $reset->up();

    foreach (['bills', 'bill_items', 'payments', 'games', 'hands', 'hand_scores', 'loyalty_moves', 'table_sessions', 'journals'] as $t) {
        expect(DB::table($t)->count())->toBe(0, $t);
    }
    expect(DB::table('members')->where('id', $member->id)->exists())->toBeTrue()
        ->and(DB::table('products')->where('name', 'Kebab ayam')->exists())->toBeTrue()
        ->and(DB::table('settings')->count())->toBeGreaterThan(0);
    $this->getJson('/api/v1/pos/tables')->assertOk();
    $this->getJson('/api/v1/public/tv')->assertOk();
});

function tid(int $n): int
{
    return (int) DB::table('venue_tables')->orderBy('sort')->orderBy('id')->skip($n - 1)->value('id');
}

function typeId(): int
{
    return (int) DB::table('table_types')->orderBy('sort')->value('id');
}
