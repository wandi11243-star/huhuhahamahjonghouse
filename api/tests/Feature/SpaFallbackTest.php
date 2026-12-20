<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;

beforeEach(function (): void {
    $this->index = tempnam(sys_get_temp_dir(), 'spa');
    File::put($this->index, '<!doctype html><title>spa</title><script>window.x=1</script><script src="/a.js"></script><script type="application/json">{}</script>');
    config(['huhuhaha.spa_shell' => $this->index]);
});

afterEach(function (): void {
    File::delete($this->index);
});

it('serves the SPA shell for page paths, including dynamic ones', function (string $path): void {
    $this->get($path)->assertOk()->assertHeader('Content-Type', 'text/html; charset=UTF-8');
})->with(['/', '/pos/meja', '/m/m1-k7q2', '/masuk']);

it('never answers API or sanctum paths with the SPA shell', function (): void {
    $this->getJson('/api/v1/tidak-ada')->assertNotFound()->assertJsonPath('error.code', 'tidak_ditemukan');
    $this->get('/api/v1/tidak-ada')->assertNotFound();
    $this->get('/sanctum/tidak-ada')->assertNotFound();
});

it('returns 404 when the build has not been copied yet', function (): void {
    File::delete($this->index);

    $this->get('/pos/meja')->assertNotFound();
});

it('allows only the inline scripts of the shell by hash and sends strict security headers', function (): void {
    $response = $this->get('/pos/meja');

    $csp = (string) $response->headers->get('Content-Security-Policy');
    $directives = collect(explode(';', $csp))->mapWithKeys(fn (string $d): array => [strtok(trim($d), ' ') => trim($d)]);
    expect($directives['script-src'])->toContain("'self' 'sha256-".base64_encode(hash('sha256', 'window.x=1', true))."'")
        ->not->toContain('unsafe-inline')->not->toContain('unsafe-eval')
        ->and($csp)->toContain("frame-ancestors 'none'")->toContain("object-src 'none'")->not->toContain('unsafe-eval');
    $response->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('X-Frame-Options', 'DENY')
        ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
        // Kamera hanya untuk halaman sendiri: dipakai memindai QR meja.
        ->assertHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
});

it('locks down API responses with the strictest policy and no caching', function (): void {
    $response = $this->getJson('/api/v1/public/venue');

    $response->assertOk()->assertHeader('Cache-Control', 'no-store, private')
        ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
});

it('does not open the API to other origins (no wildcard CORS)', function (): void {
    $response = $this->getJson('/api/v1/public/venue', ['Origin' => 'https://evil.example']);

    $response->assertOk();
    expect($response->headers->has('Access-Control-Allow-Origin'))->toBeFalse();

    $preflight = $this->call('OPTIONS', '/api/v1/pos/dashboard', server: [
        'HTTP_ORIGIN' => 'https://evil.example',
        'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
    ]);
    expect($preflight->headers->has('Access-Control-Allow-Origin'))->toBeFalse();
});

it('serves the app shell without cookies so a background fetch cannot overwrite a fresh login', function (): void {
    $shell = tempnam(sys_get_temp_dir(), 'spa');
    file_put_contents($shell, '<html><body>app</body></html>');
    config(['huhuhaha.spa_shell' => $shell]);

    foreach (['/', '/masuk', '/m/m1-k7q2'] as $path) {
        $response = $this->get($path)->assertOk()->assertHeader('Content-Security-Policy');
        expect($response->headers->getCookies())->toBeEmpty();
    }
    unlink($shell);
});

it('serves the TV board as its own old-browser page with an external ES5 script', function (): void {
    File::delete($this->index);

    $page = $this->get('/tv');

    // Browser TV lama hanya mengenal CSP versi 1, jadi tidak ada skrip inline yang bergantung pada hash.
    $page->assertOk()->assertHeader('Content-Type', 'text/html; charset=UTF-8')->assertSee('<script src="/tv.js"></script>', false);
    expect(preg_match('#<script>#', $page->getContent()))->toBe(0)
        ->and((string) $page->headers->get('Content-Security-Policy'))->toContain("script-src 'self'")->not->toContain('unsafe-eval');

    $script = $this->get('/tv.js');
    $script->assertOk()->assertHeader('Content-Type', 'application/javascript; charset=UTF-8');
    expect($script->getContent())->toContain('/public/tv')->not->toContain('=>')->not->toContain('const ')->not->toContain('fetch(');
});
