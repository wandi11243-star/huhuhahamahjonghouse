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
    return in_array($class, $middleware, true);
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
