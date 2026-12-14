<?php

declare(strict_types=1);

use App\Models\Member;
use App\Models\Staff;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    RateLimiter::clear('login');
});

function registerMember(array $over = []): array
{
    return array_merge([
        'name' => 'Budi Santoso',
        'nickname' => 'Budi',
        'phone' => '081234567890',
        'pin' => '123456',
        'agreed' => true,
    ], $over);
}

it('registers a member and returns the session identity', function (): void {
    $this->postJson('/api/v1/member/register', registerMember())
        ->assertCreated()
        ->assertJsonPath('data.nickname', 'Budi')
        ->assertJsonMissingPath('data.pin_hash');

    $this->getJson('/api/v1/member/me')->assertOk()->assertJsonPath('data.phone', '6281234567890');
});

it('rejects duplicate phone numbers', function (): void {
    $this->postJson('/api/v1/member/register', registerMember())->assertCreated();
    $this->app['auth']->forgetGuards();
    $this->postJson('/api/v1/member/register', registerMember(['nickname' => 'Lain']))->assertStatus(409);
});

it('logs a member in and rejects a wrong PIN', function (): void {
    $this->postJson('/api/v1/member/register', registerMember())->assertCreated();
    $this->postJson('/api/v1/member/logout')->assertOk();

    $this->postJson('/api/v1/member/login', ['phone' => '081234567890', 'pin' => '000000'])
        ->assertStatus(401)
        ->assertJsonPath('error.code', 'pin_salah');
    $this->postJson('/api/v1/member/login', ['phone' => '081234567890', 'pin' => '123456'])->assertOk();
});

it('requires login for member endpoints', function (): void {
    $this->getJson('/api/v1/member/me')->assertStatus(401)->assertJsonPath('error.code', 'belum_masuk');
});

it('locks the account after five wrong PINs', function (): void {
    $this->postJson('/api/v1/member/register', registerMember())->assertCreated();
    $this->postJson('/api/v1/member/logout');

    foreach (range(1, 5) as $i) {
        RateLimiter::clear('login');
        $this->postJson('/api/v1/member/login', ['phone' => '081234567890', 'pin' => '000000']);
    }
    RateLimiter::clear('login');
    $this->postJson('/api/v1/member/login', ['phone' => '081234567890', 'pin' => '123456'])
        ->assertStatus(429)
        ->assertJsonPath('error.code', 'terkunci');
});

it('sets up the first owner only once', function (): void {
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonPath('data.needs_setup', true);

    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'username' => 'wandi', 'password' => 'rahasia-toko', 'pin' => '654321'])->assertCreated();
    expect(Staff::query()->count())->toBe(1);

    $this->postJson('/api/v1/staff/setup', ['name' => 'Penyusup', 'username' => 'penyusup', 'password' => 'rahasia-lain', 'pin' => '111111'])->assertStatus(409);
    expect(Staff::query()->count())->toBe(1);
});

it('requires the setup key when configured', function (): void {
    config(['huhuhaha.owner_setup_key' => 'rahasia']);

    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'username' => 'wandi', 'password' => 'rahasia-toko', 'pin' => '654321'])->assertForbidden();
    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'username' => 'wandi', 'password' => 'rahasia-toko', 'pin' => '654321', 'setup_key' => 'rahasia'])->assertCreated();
});

it('logs staff in with username and password, with one message for every wrong attempt', function (): void {
    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'username' => ' Wandi ', 'password' => 'rahasia-toko', 'pin' => '654321'])->assertCreated();
    $this->postJson('/api/v1/staff/logout')->assertOk();

    $wrong = $this->postJson('/api/v1/staff/login', ['username' => 'wandi', 'password' => 'salah-semua'])->assertStatus(401)->json('error');
    $unknown = $this->postJson('/api/v1/staff/login', ['username' => 'tidakada', 'password' => 'salah-semua'])->assertStatus(401)->json('error');
    expect($unknown)->toBe($wrong);
    // PIN hanya untuk persetujuan, bukan untuk masuk, begitu password sudah ada.
    $this->postJson('/api/v1/staff/login', ['username' => 'wandi', 'password' => '654321'])->assertStatus(401);
    $this->postJson('/api/v1/staff/login', ['username' => 'WANDI', 'password' => 'rahasia-toko'])->assertOk()->assertJsonPath('data.role', 'owner');
});

it('lets an account from before passwords existed sign in with its PIN until a password is set', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $this->postJson('/api/v1/staff/login', ['username' => 'pemilik', 'password' => '111111'])->assertOk();
    $this->getJson('/api/v1/pos/staff')->assertJsonPath('data.0.has_password', 0);

    $this->postJson('/api/v1/pos/staff', ['id' => $owner->id, 'password' => 'pendek'])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff', ['id' => $owner->id, 'password' => 'rahasia-toko'])->assertOk();
    // Mengganti password mengakhiri sesi lama.
    $this->app['auth']->forgetGuards();
    $this->getJson('/api/v1/pos/staff')->assertStatus(401);
    $this->postJson('/api/v1/staff/login', ['username' => 'pemilik', 'password' => '111111'])->assertStatus(401);
    $this->postJson('/api/v1/staff/login', ['username' => 'pemilik', 'password' => 'rahasia-toko'])->assertOk();
});

it('locks a staff account after five wrong passwords and never lists staff to the public', function (): void {
    financeStaff('owner', 'Pemilik');
    foreach (range(1, 5) as $i) {
        RateLimiter::clear('login');
        $this->postJson('/api/v1/staff/login', ['username' => 'pemilik', 'password' => 'salah'])->assertStatus(401);
    }
    $this->postJson('/api/v1/staff/login', ['username' => 'pemilik', 'password' => '111111'])->assertStatus(429);
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonMissingPath('data.names')->assertDontSee('Pemilik');
});

it('keeps member and staff sessions separate', function (): void {
    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'username' => 'wandi', 'password' => 'rahasia-toko', 'pin' => '654321'])->assertCreated();
    $this->getJson('/api/v1/member/me')->assertStatus(401);
    expect(Member::query()->count())->toBe(0);
});
