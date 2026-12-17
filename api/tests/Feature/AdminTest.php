<?php

declare(strict_types=1);

use App\Modules\Venue\Services\SettingsService;
use Carbon\CarbonImmutable;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

it('lets only the owner manage staff and keeps names unique and the owner active', function (): void {
    $owner = financeStaff('owner', 'Bu Owner');
    financeActAs($owner);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani', 'username' => 'rani', 'password' => 'rahasia-rani', 'role' => 'kasir', 'pin' => '12'])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani', 'role' => 'kasir'])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani', 'username' => 'ra ni', 'password' => 'rahasia-rani'])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani', 'username' => 'rani', 'password' => 'rahasia-rani', 'supervisor' => true])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani', 'username' => 'rani', 'password' => 'rahasia-rani', 'role' => 'kasir'])->assertOk();
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani', 'username' => 'rani2', 'password' => 'rahasia-rani'])->assertStatus(409);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Rani Dua', 'username' => 'RANI', 'password' => 'rahasia-rani'])->assertStatus(409);
    $rani = (int) DB::table('staff')->where('name', 'Rani')->value('id');
    $this->postJson('/api/v1/pos/staff', ['id' => $rani, 'role' => 'floor', 'active' => true])->assertOk();
    expect(DB::table('staff')->where('id', $rani)->value('role'))->toBe('floor');
    $this->postJson('/api/v1/pos/staff', ['id' => $owner->id, 'active' => false])->assertStatus(409);
    $this->getJson('/api/v1/pos/staff')->assertOk()->assertJsonMissingPath('data.0.pin_hash')->assertJsonMissingPath('data.0.password_hash');

    $this->postJson('/api/v1/staff/logout');
    $this->postJson('/api/v1/staff/login', ['username' => 'rani', 'password' => 'rahasia-rani'])->assertOk();
    $this->getJson('/api/v1/pos/staff')->assertOk()->assertJsonMissingPath('data.0.username');
    $this->postJson('/api/v1/pos/staff', ['name' => 'Lain', 'pin' => '111111'])->assertStatus(403);

    financeActAs($owner);
    $this->postJson('/api/v1/pos/staff', ['id' => $rani, 'password' => 'rahasia-baru'])->assertOk();
    $this->postJson('/api/v1/staff/logout');
    $this->postJson('/api/v1/staff/login', ['username' => 'rani', 'password' => 'rahasia-rani'])->assertStatus(401);
});

it('allows several owners, but an owner cannot demote or switch off their own account', function (): void {
    $owner = financeStaff('owner', 'Bu Owner');
    financeActAs($owner);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Pak Dua', 'username' => 'pakdua', 'password' => 'rahasia-dua', 'role' => 'owner'])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Pak Dua', 'username' => 'pakdua', 'password' => 'rahasia-dua', 'role' => 'owner', 'pin' => '246810'])->assertOk();
    $dua = DB::table('staff')->where('username', 'pakdua')->first();
    expect($dua->role)->toBe('owner')->and((bool) $dua->supervisor)->toBeTrue();

    $this->postJson('/api/v1/pos/staff', ['id' => $owner->id, 'role' => 'kasir'])->assertStatus(409);
    $this->postJson('/api/v1/pos/staff', ['name' => 'Sinta', 'username' => 'sinta', 'password' => 'rahasia-sinta', 'role' => 'kasir'])->assertOk();
    $sinta = (int) DB::table('staff')->where('username', 'sinta')->value('id');
    $this->postJson('/api/v1/pos/staff', ['id' => $sinta, 'role' => 'owner'])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['id' => $sinta, 'role' => 'owner', 'pin' => '135790'])->assertOk();
    expect(DB::table('staff')->where('id', $sinta)->value('role'))->toBe('owner');

    $this->postJson('/api/v1/staff/logout');
    $this->postJson('/api/v1/staff/login', ['username' => 'pakdua', 'password' => 'rahasia-dua'])->assertOk();
    $this->postJson('/api/v1/pos/staff', ['id' => $sinta, 'role' => 'kasir', 'supervisor' => false])->assertOk();
    $this->postJson('/api/v1/pos/staff', ['id' => $owner->id, 'active' => false])->assertOk();
    expect(DB::table('staff')->where('id', $sinta)->value('role'))->toBe('kasir')
        ->and((bool) DB::table('staff')->where('id', $owner->id)->value('active'))->toBeFalse();
    $this->postJson('/api/v1/pos/staff', ['id' => $dua->id, 'active' => false])->assertStatus(409);
});

it('assigns and replaces nfc tags, resets a member pin which ends their session, and lets only the owner block', function (): void {
    $m = financeMember('Gita');
    memberLogin($m);
    $this->getJson('/api/v1/member/me')->assertOk();

    financeActAs(financeStaff('kasir', 'Sari'));
    $a = $this->postJson("/api/v1/pos/members/{$m->id}/tag")->assertOk()->json('data.code');
    $b = $this->postJson("/api/v1/pos/members/{$m->id}/tag")->assertOk()->json('data.code');
    expect($a)->not->toBe($b)->and(DB::table('nfc_tags')->where('member_id', $m->id)->count())->toBe(1);
    $this->postJson('/api/v1/pos/members/999999/tag')->assertNotFound();
    $this->postJson("/api/v1/pos/members/{$m->id}/tag/remove")->assertOk();
    expect(DB::table('nfc_tags')->count())->toBe(0);

    $this->postJson("/api/v1/pos/members/{$m->id}/pin", ['pin' => 'abc'])->assertStatus(422);
    $this->postJson("/api/v1/pos/members/{$m->id}/pin", ['pin' => '654321'])->assertOk();
    $this->postJson("/api/v1/pos/members/{$m->id}/block", ['blocked' => true])->assertStatus(403);

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->postJson("/api/v1/pos/members/{$m->id}/block", ['blocked' => true, 'reason' => 'curang'])->assertOk();
    expect((bool) DB::table('members')->where('id', $m->id)->value('blocked'))->toBeTrue()
        ->and(DB::table('audit_log')->where('action', 'blokir_member')->exists())->toBeTrue();
    RateLimiter::clear('login');
    $this->postJson('/api/v1/member/login', ['phone' => $m->phone, 'pin' => '654321'])->assertStatus(403);
});

it('saves pricing in one transaction, validates it, and reports the owner dashboard, badges and money checks', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson('/api/v1/pos/pricing', [])->assertStatus(403);
    $this->getJson('/api/v1/pos/pricing')->assertOk()->assertJsonStructure(['data' => ['types', 'packages', 'happy', 'holidays', 'discounts', 'packs', 'billing']]);
    $this->getJson('/api/v1/pos/badges')->assertOk()->assertJsonPath('data.calls', 0);
    $this->getJson('/api/v1/pos/checks/money')->assertStatus(403);

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $before = DB::table('table_types')->count();
    $this->postJson('/api/v1/pos/pricing', ['types' => [['name' => 'VIP', 'rate_weekday' => 90000]], 'happy' => [['name' => 'Terbalik', 'start_min' => 600, 'end_min' => 500]]])->assertStatus(422);
    $this->postJson('/api/v1/pos/pricing', ['types' => [['name' => 'VIP', 'rate_weekday' => 90000]], 'happy' => [['name' => 'Terbalik', 'days' => [1], 'start_min' => 600, 'end_min' => 500, 'rates' => []]]])->assertStatus(422);
    expect(DB::table('table_types')->count())->toBe($before);

    $out = $this->postJson('/api/v1/pos/pricing', [
        'types' => [['name' => 'VIP', 'rate_weekday' => 90000]], 'holidays' => [['day' => '2030-08-17', 'name' => 'HUT RI']],
        'discounts' => [['name' => 'Komunitas', 'pct' => 10]], 'billing' => ['alarm_min' => 7],
    ])->assertOk()->json('data');
    $vip = collect($out['types'])->firstWhere('name', 'VIP');
    expect($vip['rate_weekend'])->toBe(90000)->and($vip['rate_holiday'])->toBe(90000)->and($out['holidays'])->toHaveCount(1)->and($out['billing']['alarm_min'])->toBe(7);

    $dash = $this->getJson('/api/v1/pos/dashboard?period=7')->assertOk()->json('data');
    expect($dash['sales']['heat'])->toHaveCount(7)->and($dash['sales']['heat'][0]['hours'])->toHaveCount(24)->and($dash['checklist'])->not->toBeEmpty();
    $this->getJson('/api/v1/pos/dashboard?period=nonsense')->assertStatus(422);
    $this->getJson('/api/v1/pos/checks/money?days=7')->assertOk()->assertJsonStructure(['data' => ['discounts', 'voids', 'refunds', 'cash_diff', 'shift_diff', 'stock', 'dp', 'stale_bills']]);
    $this->getJson('/api/v1/pos/checks/money?days=99')->assertStatus(422);
});

it('falls back to the default value when an older database lacks a setting', function (): void {
    DB::table('settings')->whereIn('name', ['day_cutoff', 'kitchen_late_min'])->delete();
    financeActAs(financeStaff('owner', 'Bu Owner'));

    $this->getJson('/api/v1/pos/dashboard')->assertOk();
    $this->getJson('/api/v1/pos/tables')->assertOk();
    expect(app(SettingsService::class)->get('day_cutoff'))->toBe(4);
});

it('lets only the owner choose the bottom tabs, from the known menus only', function (): void {
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonPath('data.tabs', 'meja,pesanan,member');

    financeActAs(financeStaff('kasir', 'Rani'));
    $this->postJson('/api/v1/pos/settings', ['pos_tabs' => 'meja'])->assertForbidden();

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $this->postJson('/api/v1/pos/settings', ['pos_tabs' => ''])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['pos_tabs' => 'meja,hack'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['pos_tabs' => 'meja,meja'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['pos_tabs' => 'meja,pesanan,member,game,acara'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['pos_tabs' => 'game,meja'])->assertOk()->assertJsonPath('data.pos_tabs', 'game,meja');
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonPath('data.tabs', 'game,meja');
});

it('holds unused features by default and lets only the owner turn them on', function (): void {
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonPath('data.features_off', 'pesanan,menu,tetangga,cek');

    financeActAs(financeStaff('kasir', 'Rani'));
    $this->postJson('/api/v1/pos/settings', ['features_off' => ''])->assertForbidden();

    financeActAs(financeStaff('owner', 'Bu Owner'));
    $keys = fn (): array => array_column($this->getJson('/api/v1/pos/dashboard')->assertOk()->json('data.checklist'), 'key');
    expect($keys())->not->toContain('stok');

    $this->postJson('/api/v1/pos/settings', ['features_off' => 'menu,hack'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['features_off' => 'menu,menu'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['features_off' => 'cek'])->assertOk()->assertJsonPath('data.features_off', 'cek');
    expect($keys())->toContain('stok');
    $this->postJson('/api/v1/pos/settings', ['features_off' => ''])->assertOk()->assertJsonPath('data.features_off', '');
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonPath('data.features_off', '');
});

it('shows the owner any past month on the dashboard', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-14 12:00:00', 'Asia/Jakarta'));
    foreach (['2026-01-31' => 70000, '2026-02-01' => 10000, '2026-02-28' => 25000, '2026-03-01' => 90000] as $day => $total) {
        DB::table('bills')->insert(['status' => 'paid', 'business_day' => $day, 'total' => $total, 'opened_at' => $day.' 10:00:00']);
    }
    financeActAs(financeStaff('owner', 'Bu Owner'));

    $this->getJson('/api/v1/pos/dashboard?period=2026-02')->assertOk()
        ->assertJsonPath('data.from', '2026-02-01')->assertJsonPath('data.to', '2026-02-28')
        ->assertJsonPath('data.sales.days', 28)->assertJsonPath('data.sales.totals.total', 35000);
    $this->getJson('/api/v1/pos/dashboard?period=2026-12')->assertOk()->assertJsonPath('data.from', '2026-12-01')->assertJsonPath('data.to', '2026-12-14');
    $this->getJson('/api/v1/pos/dashboard?period=2027-01')->assertStatus(422);
    $this->getJson('/api/v1/pos/dashboard?period=2026-13')->assertStatus(422);

    financeActAs(financeStaff('kasir', 'Rani'));
    $this->getJson('/api/v1/pos/dashboard?period=2026-02')->assertOk()->assertJsonPath('data.sales', null);
});

it('sends pricing in a shape the form can save back unchanged', function (): void {
    financeActAs(financeStaff('owner', 'Bu Owner'));
    DB::table('packages')->orderBy('id')->limit(1)->update(['active' => false]);
    $before = [DB::table('happy_hours')->get()->all(), DB::table('packages')->get()->all()];
    $p = $this->getJson('/api/v1/pos/pricing')->assertOk()->json('data');
    expect($p['happy'][0]['days'])->toBe([1, 2, 3, 4, 5])->and($p['happy'][0]['rates'])->toBeArray()->not->toBeEmpty()
        ->and($p['packages'][0]['type_ids'])->toBeArray()->not->toBeEmpty()->and($p['packages'][0]['active'])->toBeFalse();

    $this->postJson('/api/v1/pos/pricing', ['happy' => $p['happy']])->assertOk();
    $this->postJson('/api/v1/pos/pricing', ['packages' => $p['packages']])->assertOk();
    expect([DB::table('happy_hours')->get()->all(), DB::table('packages')->get()->all()])->toEqual($before);
});
