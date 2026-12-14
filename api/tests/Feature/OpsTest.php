<?php

declare(strict_types=1);

use App\Modules\Venue\Services\SettingsService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    DB::table('products')->whereNotNull('stock')->update(['stock' => 50]);
    RateLimiter::clear('login');
});

function opsTable(): array
{
    $t = DB::table('venue_tables')->where('active', true)->orderBy('id')->first();

    return [(int) $t->id, (string) $t->code];
}

it('opens and closes a cashier shift against the cash journal and demands a note for a difference', function (): void {
    financeActAs(financeStaff('floor', 'Lantai'));
    $this->getJson('/api/v1/pos/shifts/me')->assertStatus(403);

    financeActAs(financeStaff('kasir', 'Sari'));
    $this->getJson('/api/v1/pos/shifts/me')->assertOk()->assertJsonPath('data.open', false);
    $this->postJson('/api/v1/pos/shifts/open', ['opening_cash' => 200000])->assertOk();
    $this->postJson('/api/v1/pos/shifts/open', ['opening_cash' => 1])->assertStatus(409);
    $this->getJson('/api/v1/pos/shifts/me')->assertOk()->assertJsonPath('data.expected', 200000);
    $this->postJson('/api/v1/pos/shifts/close', ['counted' => 190000])->assertStatus(422);
    $this->postJson('/api/v1/pos/shifts/close', ['counted' => 190000, 'note' => 'kembalian kurang'])->assertOk()->assertJsonPath('data.diff', -10000);
    $this->postJson('/api/v1/pos/shifts/close', ['counted' => 0])->assertStatus(409);
    $this->getJson('/api/v1/pos/shifts')->assertStatus(403);

    $this->postJson('/api/v1/pos/attendance/clock')->assertOk()->assertJsonPath('data.in', true);
    $this->postJson('/api/v1/pos/attendance/clock')->assertOk()->assertJsonPath('data.in', false);
    $this->getJson('/api/v1/pos/attendance')->assertOk()->assertJsonCount(1, 'data.rows');

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->getJson('/api/v1/pos/shifts')->assertOk()->assertJsonCount(1, 'data');
    $today = $this->getJson('/api/v1/pos/attendance')->json('data.day');
    $this->getJson("/api/v1/pos/attendance/summary?from={$today}&to={$today}")->assertOk()->assertJsonPath('data.0.name', 'Sari');
});

it('takes guest orders from the phone and lets staff accept or reject them', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    [$tableId, $code] = opsTable();
    $water = (int) DB::table('products')->where('name', 'Air mineral')->value('id');

    // Pesanan ditahan: tamu ditolak walau pengaturan pesan dari HP menyala.
    $this->getJson('/api/v1/play/menu')->assertOk()->assertJsonPath('data.guest_order', false)->assertJsonPath('data.orders_held', true);
    $this->postJson('/api/v1/play/order', ['code' => $code, 'items' => [['product_id' => $water, 'qty' => 2]]])->assertStatus(403);
    app(SettingsService::class)->set('features_off', '');

    app(SettingsService::class)->set('guest_order', 0);
    $this->postJson('/api/v1/play/call', ['code' => $code, 'kind' => 'staf'])->assertStatus(409);
    $this->postJson('/api/v1/play/order', ['code' => $code, 'items' => [['product_id' => $water, 'qty' => 2]]])->assertStatus(403);

    app(SettingsService::class)->set('guest_order', 1);
    $this->postJson("/api/v1/pos/tables/{$tableId}/start")->assertCreated();
    $menu = $this->getJson('/api/v1/play/menu')->assertOk()->assertJsonPath('data.guest_order', true)->json('data.products');
    expect($menu)->not->toBeEmpty()->and(collect($menu)->every(fn (array $p): bool => is_array($p['options'])))->toBeTrue();
    $this->postJson('/api/v1/play/order', ['code' => $code, 'items' => []])->assertStatus(422);
    $this->postJson('/api/v1/play/order', ['code' => $code, 'name' => 'Rudi', 'items' => [['product_id' => $water, 'qty' => 2]]])->assertOk();
    $this->postJson('/api/v1/play/order', ['code' => $code, 'items' => [['product_id' => $water]]])->assertOk();

    $this->postJson('/api/v1/play/call', ['code' => $code, 'kind' => 'staf'])->assertOk()->assertJsonPath('data.already', false);
    $this->postJson('/api/v1/play/call', ['code' => $code, 'kind' => 'staf'])->assertOk()->assertJsonPath('data.already', true);
    $call = (int) DB::table('table_calls')->value('id');
    $this->postJson("/api/v1/pos/calls/{$call}/done")->assertOk();

    $bill = $this->getJson("/api/v1/play/bill/{$code}")->assertOk()->json('data');
    expect($bill['running'])->toBeTrue()->and($bill['fnb'])->toBe(0);

    $rows = $this->getJson('/api/v1/pos/orders?station=bar')->assertOk()->json('data.rows');
    $waiting = collect($rows)->where('status', 'menunggu');
    expect($waiting)->toHaveCount(2);
    $ids = $waiting->pluck('id')->all();

    $this->postJson('/api/v1/pos/orders/confirm', ['ids' => [$ids[0]], 'accept' => true])->assertOk();
    $this->postJson('/api/v1/pos/orders/confirm', ['ids' => [$ids[1]], 'accept' => false, 'reason' => 'habis'])->assertOk();
    expect((int) DB::table('products')->where('id', $water)->value('stock'))->toBe(48)
        ->and(DB::table('bill_items')->where('id', $ids[1])->value('status'))->toBe('ditolak');
    $this->getJson("/api/v1/play/bill/{$code}")->assertJsonPath('data.fnb', (int) DB::table('bill_items')->where('id', $ids[0])->selectRaw('price*qty AS v')->value('v'));

    $this->postJson('/api/v1/pos/orders/status', ['ids' => [$ids[0]], 'status' => 'siap'])->assertOk();
    $this->postJson('/api/v1/pos/orders/status', ['ids' => [$ids[0]], 'status' => 'diantar'])->assertOk();
    $item = DB::table('bill_items')->where('id', $ids[0])->first();
    expect($item->status)->toBe('diantar')->and($item->ready_at)->not->toBeNull()->and($item->served_at)->not->toBeNull();
    $this->getJson('/api/v1/pos/orders?scope=selesai')->assertOk()->assertJsonCount(2, 'data.rows');
});

it('keeps a walk-in queue and shows only first names on the public screen when enabled', function (): void {
    financeActAs(financeStaff('floor', 'Lantai'));
    $this->postJson('/api/v1/pos/queue', ['name' => 'A'])->assertStatus(422);
    $this->postJson('/api/v1/pos/queue', ['name' => 'Budi Santoso', 'type_id' => 999999])->assertStatus(422);
    $this->postJson('/api/v1/pos/queue', ['name' => 'Budi Santoso', 'phone' => '0812-5550-9999', 'pax' => 4])->assertOk();
    $id = (int) DB::table('queue_entries')->value('id');

    $this->getJson('/api/v1/public/queue')->assertStatus(404);
    app(SettingsService::class)->set('queue_public', 1);
    $this->getJson('/api/v1/public/queue')->assertOk()->assertJsonPath('data.rows.0.name', 'Budi')->assertJsonMissingPath('data.rows.0.phone');

    $this->postJson("/api/v1/pos/queue/{$id}/status", ['status' => 'dipanggil'])->assertOk();
    expect(DB::table('queue_entries')->where('id', $id)->value('called_at'))->not->toBeNull();
    $this->postJson("/api/v1/pos/queue/{$id}/status", ['status' => 'nonsense'])->assertStatus(422);
    $board = $this->getJson('/api/v1/pos/queue')->assertOk()->json('data');
    expect($board['rows'])->toHaveCount(1)->and($board['free'])->toBeGreaterThan(0);
    $this->postJson("/api/v1/pos/queue/{$id}/status", ['status' => 'duduk'])->assertOk();
    $this->getJson('/api/v1/public/queue')->assertOk()->assertJsonCount(0, 'data.rows');
});

it('serves public venue, tv and player pages without private data, and lets a member see and spend points', function (): void {
    $m = financeMember('Fani');
    $this->getJson('/api/v1/public/venue')->assertOk()->assertJsonStructure(['data' => ['name', 'tagline']]);
    $tv = $this->getJson('/api/v1/public/tv')->assertOk()->json('data');
    expect($tv)->toHaveKeys(['malam', 'minggu', 'musim', 'live_info', 'season_key'])
        ->and($tv['slides'])->toHaveCount(1)->and($tv['slides'][0]['key'])->toBe('bulan-orama108')->and($tv['slides'][0]['rows'])->toBe([]);
    expect($tv['slide_seconds'])->toBe(15);
    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->postJson('/api/v1/pos/settings', ['tv_seconds' => 2])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['tv_seconds' => 30])->assertOk();
    $this->getJson('/api/v1/public/tv')->assertOk()->assertJsonPath('data.slide_seconds', 30);
    $this->getJson('/api/v1/public/player/Fani')->assertOk()->assertJsonPath('data.nickname', 'Fani')->assertJsonMissingPath('data.phone');
    $this->getJson('/api/v1/public/player/Hantu')->assertNotFound();
    DB::table('nfc_tags')->insert(['code' => 'TAG123', 'member_id' => $m->id, 'created_at' => now()]);
    $this->getJson('/api/v1/public/tag/TAG123')->assertOk()->assertJsonPath('data.linked', true);
    $this->getJson('/api/v1/public/tag/NOPE')->assertOk()->assertJsonPath('data.linked', false);

    $this->getJson('/api/v1/member/wallet')->assertStatus(401);
    memberLogin($m);
    $wallet = $this->getJson('/api/v1/member/wallet')->assertOk()->json('data');
    expect($wallet['balance'])->toBe(0)->and($wallet['rules']['tiers'])->toHaveCount(2);

    DB::table('loyalty_moves')->insert(['member_id' => $m->id, 'kind' => 'koreksi', 'points' => 500, 'note' => 'uji', 'occurred_at' => now()]);
    $rewardId = (int) DB::table('rewards')->where('active', true)->whereIn('kind', ['potongan', 'produk', 'jam'])->orderBy('points')->value('id');
    $this->postJson('/api/v1/member/redeem', ['reward_id' => $rewardId])->assertOk();
    expect(DB::table('vouchers')->where('member_id', $m->id)->count())->toBe(1);
});

it('shows guests how many tables are free, as numbers only', function (): void {
    $total = DB::table('venue_tables')->where('active', true)->count();
    $this->getJson('/api/v1/public/home')->assertOk()->assertExactJson(['data' => ['tables' => $total, 'free' => $total, 'rule' => 'orama108']]);

    $table = (int) DB::table('venue_tables')->where('active', true)->value('id');
    DB::table('table_sessions')->insert(['table_id' => $table, 'started_at' => now()]);
    $this->getJson('/api/v1/public/home')->assertOk()->assertJsonPath('data.free', $total - 1);

    DB::table('table_sessions')->where('table_id', $table)->update(['ended_at' => now()]);
    $this->getJson('/api/v1/public/home')->assertOk()->assertJsonPath('data.free', $total);
});
