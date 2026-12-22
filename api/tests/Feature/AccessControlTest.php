<?php

declare(strict_types=1);

use Database\Seeders\DatabaseSeeder;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

/**
 * Semua rute /api/v1 dengan middleware dan jalur contoh (parameter diisi 1).
 *
 * @return list<array{method: string, uri: string, middleware: list<string>}>
 */
function apiRoutes(): array
{
    $routes = [];
    foreach (Route::getRoutes()->getRoutes() as $route) {
        /** @var RouteDefinition $route */
        if (! str_starts_with($route->uri(), 'api/v1/')) {
            continue;
        }
        $routes[] = [
            'method' => $route->methods()[0] === 'GET' ? 'GET' : $route->methods()[0],
            'uri' => '/'.preg_replace('/\{[^}]+\}/', '1', $route->uri()),
            'middleware' => $route->gatherMiddleware(),
        ];
    }

    return $routes;
}

/**
 * @param  list<string>  $middleware
 */
function hasMiddleware(array $middleware, string $class): bool
{
    // owner:harga dan sejenisnya tetap dihitung sebagai middleware owner.
    return array_filter($middleware, fn (string $m): bool => $m === $class || str_starts_with($m, $class.':')) !== [];
}

it('keeps the list of public endpoints explicit, so a new open endpoint is a conscious decision', function (): void {
    $public = [];
    foreach (apiRoutes() as $r) {
        if (! hasMiddleware($r['middleware'], 'staff') && ! hasMiddleware($r['middleware'], 'member')) {
            $public[] = $r['method'].' '.preg_replace('#/1(?=/|$)#', '/{x}', $r['uri']);
        }
    }
    sort($public);

    expect($public)->toBe([
        'GET /api/v1/health',
        'GET /api/v1/play/bill/{x}',
        'GET /api/v1/play/menu',
        'GET /api/v1/play/table/{x}',
        'GET /api/v1/public/events',
        'GET /api/v1/public/events/{x}',
        'GET /api/v1/public/home',
        'GET /api/v1/public/leaderboard',
        'GET /api/v1/public/photo/1.jpg',
        'GET /api/v1/public/player/{x}',
        'GET /api/v1/public/queue',
        'GET /api/v1/public/rules',
        'GET /api/v1/public/tag/{x}',
        'GET /api/v1/public/tv',
        'GET /api/v1/public/venue',
        'GET /api/v1/staff/status',
        'POST /api/v1/member/login',
        'POST /api/v1/member/login-tag',
        'POST /api/v1/member/logout',
        'POST /api/v1/member/register',
        'POST /api/v1/play/call',
        'POST /api/v1/play/order',
        'POST /api/v1/staff/login',
        'POST /api/v1/staff/logout',
        'POST /api/v1/staff/setup',
    ]);
});

it('turns away anonymous users from every staff endpoint', function (): void {
    foreach (apiRoutes() as $r) {
        if (! hasMiddleware($r['middleware'], 'staff')) {
            continue;
        }
        $this->json($r['method'], $r['uri'])->assertStatus(401);
    }
});

it('turns away anonymous users and staff sessions from every member endpoint', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    foreach (apiRoutes() as $r) {
        if (hasMiddleware($r['middleware'], 'member')) {
            $this->json($r['method'], $r['uri'])->assertStatus(401);
        }
    }
    financeActAs($owner);
    foreach (apiRoutes() as $r) {
        if (hasMiddleware($r['middleware'], 'member')) {
            $this->json($r['method'], $r['uri'])->assertStatus(401);
        }
    }
});

it('keeps owner-only endpoints away from cashiers and floor staff', function (): void {
    $routes = array_filter(apiRoutes(), fn (array $r): bool => hasMiddleware($r['middleware'], 'owner'));
    expect($routes)->not->toBeEmpty();

    foreach (['kasir' => 'Sari', 'floor' => 'Joko'] as $role => $name) {
        financeActAs(financeStaff($role, $name));
        foreach ($routes as $r) {
            $this->json($r['method'], $r['uri'])->assertStatus(403);
        }
    }
});

it('keeps money endpoints away from floor staff', function (): void {
    $routes = array_filter(apiRoutes(), fn (array $r): bool => hasMiddleware($r['middleware'], 'cashier'));
    expect($routes)->not->toBeEmpty();

    financeActAs(financeStaff('floor', 'Joko'));
    foreach ($routes as $r) {
        $this->json($r['method'], $r['uri'])->assertStatus(403);
    }
});

it('does not let a member session reach staff endpoints', function (): void {
    memberLogin(financeMember('Naga'));

    foreach (apiRoutes() as $r) {
        if (hasMiddleware($r['middleware'], 'staff')) {
            $this->json($r['method'], $r['uri'])->assertStatus(401);
        }
    }
});

it('does not let one member read or change another member\'s data', function (): void {
    $a = financeMember('Dina');
    $b = financeMember('Budi');
    DB::table('deposit_moves')->insert([
        'member_id' => $a->id, 'kind' => 'topup', 'amount' => 500000, 'method' => 'tunai',
        'business_day' => now()->toDateString(), 'occurred_at' => now(),
    ]);

    memberLogin($b);
    $this->getJson('/api/v1/member/wallet')->assertOk()->assertJsonPath('data.balance', 0);
    $this->getJson('/api/v1/member/me')->assertOk()->assertJsonPath('data.nickname', 'Budi');

    $this->postJson('/api/v1/member/redeem', ['member_id' => $a->id, 'reward_id' => 1])->assertClientError();
    expect((int) DB::table('deposit_moves')->where('member_id', $a->id)->sum('amount'))->toBe(500000);
});

it('does not let a player cancel a hand of a table they are not seated at', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $t = DB::table('venue_tables')->where('active', true)->orderBy('id')->first();
    $this->postJson("/api/v1/pos/tables/{$t->id}/start")->assertCreated();
    $gameId = $this->postJson("/api/v1/pos/tables/{$t->id}/game")->assertOk()->json('data.id');
    $a = financeMember('Dina');
    $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => 0, 'member_id' => $a->id])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/seat", ['seat' => 1, 'guest_name' => 'Tamu'])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/setup", ['first_dealer' => 0, 'ruleset' => chickenRule()])->assertOk();
    $this->postJson("/api/v1/pos/games/{$gameId}/hand", ['kind' => 'menang', 'winner' => 0, 'from' => 1])->assertOk();
    $handId = (int) DB::table('hands')->where('game_id', $gameId)->value('id');

    $outsider = financeMember('Luar');
    memberLogin($outsider);
    $this->postJson("/api/v1/play/hand/{$handId}/cancel")->assertStatus(403);
    $this->postJson('/api/v1/play/hand', ['code' => $t->code, 'kind' => 'menang', 'winner' => 0, 'from' => 1])->assertStatus(403);

    expect(DB::table('hands')->where('id', $handId)->value('status'))->not->toBe('batal');
});

it('keeps the API documentation closed outside the local environment', function (): void {
    expect(app()->environment('local'))->toBeFalse();

    $this->get('/docs/api')->assertForbidden();
    $this->get('/docs/api.json')->assertForbidden();
});

it('lets the owner build a role that can view one menu and manage another', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $joko = financeStaff('floor', 'Joko');
    financeActAs($owner);

    $roleId = $this->postJson('/api/v1/pos/staff/roles', [
        'name' => 'Supervisor lantai', 'base' => 'floor', 'perms' => ['meja' => 1, 'harga' => 2, 'reservasi' => 0, 'tidak_ada' => 2],
    ])->assertOk()->json('data.id');
    $this->postJson('/api/v1/pos/staff', ['id' => $joko->id, 'role_id' => $roleId])->assertOk();
    expect(DB::table('staff')->where('id', $joko->id)->value('role'))->toBe('floor');
    $this->getJson('/api/v1/pos/staff/roles')->assertOk()
        ->assertJsonPath('data.roles.0.perms.harga', 2)
        ->assertJsonPath('data.roles.0.staff', 1)
        ->assertJsonMissingPath('data.roles.0.perms.tidak_ada');

    financeActAs($joko);
    $this->getJson('/api/v1/staff/status')->assertOk()
        ->assertJsonPath('data.me.role_name', 'Supervisor lantai')
        ->assertJsonPath('data.me.perms.meja', 1);
    $t = DB::table('venue_tables')->where('active', true)->orderBy('id')->first();
    // Meja: lihat saja.
    $this->getJson('/api/v1/pos/tables')->assertOk();
    $this->postJson("/api/v1/pos/tables/{$t->id}/start")->assertStatus(403)
        ->assertJsonPath('error.message', 'Peran Anda hanya bisa melihat Meja & kasir, tidak bisa mengubah.');
    // Reservasi: tidak bisa.
    $this->getJson('/api/v1/pos/reservations')->assertStatus(403);
    // Harga: kelola, termasuk yang tadinya khusus pemilik.
    $this->getJson('/api/v1/pos/purchases')->assertOk();
    expect($this->postJson('/api/v1/pos/categories', ['categories' => []])->status())->not->toBe(403);
    // Akun dan peran staf tetap khusus pemilik.
    $this->getJson('/api/v1/pos/staff/roles')->assertStatus(403);
    $this->postJson('/api/v1/pos/staff', ['id' => $joko->id, 'role' => 'owner'])->assertStatus(403);
    // Uang tetap mengikuti dasar peran: lantai tidak boleh.
    $this->getJson('/api/v1/pos/bills/history')->assertStatus(403);
});

it('limits a rules-only role to the rule settings', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $sari = financeStaff('kasir', 'Sari');
    financeActAs($owner);
    $roleId = $this->postJson('/api/v1/pos/staff/roles', ['name' => 'Wasit', 'base' => 'kasir', 'perms' => ['aturan' => 2]])->json('data.id');
    $this->postJson('/api/v1/pos/staff', ['id' => $sari->id, 'role_id' => $roleId])->assertOk();

    financeActAs($sari);
    $this->getJson('/api/v1/pos/dashboard')->assertOk()
        ->assertJsonPath('data.sales', null)
        ->assertJsonPath('data.week_ago', null);
    $this->postJson('/api/v1/pos/settings', ['big_hand_faan' => 40])->assertOk();
    $this->postJson('/api/v1/pos/settings', ['venue_name' => 'Lain'])->assertStatus(403);
});

it('returns staff to the built-in role when their role is deleted', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $joko = financeStaff('kasir', 'Joko');
    financeActAs($owner);
    $roleId = $this->postJson('/api/v1/pos/staff/roles', ['name' => 'Pelayan', 'base' => 'floor', 'perms' => ['meja' => 2]])->json('data.id');
    $this->postJson('/api/v1/pos/staff', ['id' => $joko->id, 'role_id' => $roleId])->assertOk();
    $this->postJson('/api/v1/pos/staff/roles', ['name' => 'kasir', 'base' => 'kasir', 'perms' => []])->assertStatus(409);

    $this->postJson("/api/v1/pos/staff/roles/{$roleId}/delete")->assertOk();
    $row = DB::table('staff')->where('id', $joko->id)->first();
    expect($row->role_id)->toBeNull()->and($row->role)->toBe('floor');
});

it('lets the owner change menus of the built-in roles without opening anything else', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $sari = financeStaff('kasir', 'Sari');
    $joko = financeStaff('floor', 'Joko');

    financeActAs($sari);
    $this->postJson('/api/v1/pos/categories', ['categories' => []])->assertStatus(403);
    $this->postJson('/api/v1/pos/staff/roles/builtin', ['role' => 'kasir', 'perms' => ['harga' => 2]])->assertStatus(403);

    financeActAs($owner);
    $this->postJson('/api/v1/pos/staff/roles/builtin', ['role' => 'owner', 'perms' => []])->assertStatus(422);
    $this->postJson('/api/v1/pos/staff/roles/builtin', ['role' => 'kasir', 'perms' => ['harga' => 2, 'aturan' => 2, 'reservasi' => 0, 'asing' => 2]])->assertOk();
    $this->postJson('/api/v1/pos/staff/roles/builtin', ['role' => 'floor', 'perms' => ['peringkat' => 1, 'laporan' => 2]])->assertOk();
    expect($this->getJson('/api/v1/pos/staff/roles')->assertOk()->json('data.builtin'))
        ->toEqual(['kasir' => ['reservasi' => 0, 'aturan' => 2, 'harga' => 2], 'floor' => ['peringkat' => 1]]);

    financeActAs($sari);
    $this->getJson('/api/v1/staff/status')->assertOk()->assertJsonPath('data.me.perms.harga', 2)->assertJsonPath('data.me.role_name', null);
    expect($this->postJson('/api/v1/pos/categories', ['categories' => []])->status())->not->toBe(403);
    $this->getJson('/api/v1/pos/reservations')->assertStatus(403);
    // Menu yang tidak diubah tetap seperti bawaan: meja boleh, laporan pemilik dan pengaturan tidak.
    $this->getJson('/api/v1/pos/tables')->assertOk();
    $this->getJson('/api/v1/pos/finance/closes')->assertStatus(403);
    $this->postJson('/api/v1/pos/settings', ['big_hand_faan' => 40])->assertOk();
    $this->postJson('/api/v1/pos/settings', ['venue_name' => 'Lain'])->assertStatus(403);

    financeActAs($joko);
    $this->getJson('/api/v1/pos/ranks')->assertOk();
    $this->postJson('/api/v1/pos/ranks/reset')->assertStatus(403);
    $this->postJson('/api/v1/pos/categories', ['categories' => []])->assertStatus(403);

    // Dikosongkan: kembali ke bawaan.
    financeActAs($owner);
    $this->postJson('/api/v1/pos/staff/roles/builtin', ['role' => 'kasir', 'perms' => []])->assertOk();
    financeActAs($sari);
    $this->getJson('/api/v1/staff/status')->assertJsonPath('data.me.perms', null);
    $this->getJson('/api/v1/pos/reservations')->assertOk();
    $this->postJson('/api/v1/pos/categories', ['categories' => []])->assertStatus(403);
});
