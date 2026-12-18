<?php

use App\Auth\PinHasher;
use App\Models\Member;
use App\Models\Staff;
use App\Modules\Game\Services\RuleBook;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

function something()
{
    // ..
}

/*
|--------------------------------------------------------------------------
| Pembantu bersama untuk tes fitur
|--------------------------------------------------------------------------
*/

function financeStaff(string $role, string $name, string $pin = '111111'): Staff
{
    return Staff::query()->create([
        'name' => $name, 'username' => Str::slug($name, '.'), 'role' => $role, 'phone' => '', 'supervisor' => $role === 'owner',
        'pin_hash' => app(PinHasher::class)->make($pin), 'created_at' => now(),
    ]);
}

/**
 * Masuk sebagai staf lewat API (sesi dipegang test case yang sedang berjalan).
 */
function financeActAs(Staff $staff, string $pin = '111111'): void
{
    test()->postJson('/api/v1/staff/logout');
    test()->postJson('/api/v1/staff/login', ['username' => $staff->username, 'password' => $pin])->assertOk();
}

function financeMember(string $nick): Member
{
    return Member::query()->create([
        'name' => "Pemain {$nick}", 'nickname' => $nick, 'phone' => '62811'.random_int(1000000, 9999999),
        'member_code' => strtoupper(substr(md5($nick), 0, 6)), 'pin_hash' => app(PinHasher::class)->make('123456'),
        'agreed_at' => now(), 'created_at' => now(),
    ]);
}

/**
 * Masuk sebagai member lewat API (sesi dipegang test case yang sedang berjalan).
 */
function memberLogin(Member $m): void
{
    RateLimiter::clear('login');
    test()->postJson('/api/v1/member/logout');
    test()->postJson('/api/v1/member/login', ['phone' => $m->phone, 'pin' => '123456'])->assertOk();
}

/**
 * Aturan buatan dengan cara bayar Chicken Hand (Chicken bawaan sudah tidak bisa dipilih untuk game baru). Mengembalikan kuncinya.
 */
function chickenRule(): string
{
    $def = ['combos' => 'none', 'pay' => 'chicken', 'mult' => ['self' => 6, 'from' => 6, 'other' => 4], 'minFaan' => 0, 'maxFaan' => 0, 'hands' => 8,
        'kong' => null, 'penalty' => 0, 'dealerStays' => 'never', 'values' => [], 'off' => []];

    $id = DB::table('custom_rules')->insertGetId(['name' => 'Chicken Rumah', 'def' => json_encode($def), 'created_at' => now(), 'updated_at' => now()]);
    RuleBook::forget();

    return 'c'.$id;
}
