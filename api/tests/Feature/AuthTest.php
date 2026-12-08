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

    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'pin' => '654321'])->assertCreated();
    expect(Staff::query()->count())->toBe(1);

    $this->postJson('/api/v1/staff/setup', ['name' => 'Penyusup', 'pin' => '111111'])->assertStatus(409);
    expect(Staff::query()->count())->toBe(1);
});

it('requires the setup key when configured', function (): void {
    config(['huhuhaha.owner_setup_key' => 'rahasia']);

    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'pin' => '654321'])->assertForbidden();
    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'pin' => '654321', 'setup_key' => 'rahasia'])->assertCreated();
});

it('logs staff in by id and rejects wrong PIN', function (): void {
    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'pin' => '654321'])->assertCreated();
    $id = Staff::query()->value('id');
    $this->postJson('/api/v1/staff/logout')->assertOk();

    $this->postJson('/api/v1/staff/login', ['id' => $id, 'pin' => '000000'])->assertStatus(401);
    $this->postJson('/api/v1/staff/login', ['id' => $id, 'pin' => '654321'])->assertOk()->assertJsonPath('data.role', 'owner');
});

it('keeps member and staff sessions separate', function (): void {
    $this->postJson('/api/v1/staff/setup', ['name' => 'Wandi', 'pin' => '654321'])->assertCreated();
    $this->getJson('/api/v1/member/me')->assertStatus(401);
    expect(Member::query()->count())->toBe(0);
});
