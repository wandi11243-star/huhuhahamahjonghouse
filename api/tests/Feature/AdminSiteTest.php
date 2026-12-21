<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;

beforeEach(function (): void {
    $this->index = tempnam(sys_get_temp_dir(), 'spa');
    File::put($this->index, '<!doctype html><html><head><title>spa</title></head><body></body></html>');
    config(['huhuhaha.spa_shell' => $this->index, 'huhuhaha.admin_url' => 'https://admin.huhu.test']);
});

afterEach(function (): void {
    File::delete($this->index);
});

it('removes the cashier pages and staff API from the main domain', function (): void {
    $this->get('https://huhu.test/pos')->assertNotFound();
    $this->get('https://huhu.test/pos/meja')->assertNotFound();
    $this->getJson('https://huhu.test/api/v1/staff/status')->assertNotFound()->assertJsonPath('error.code', 'tidak_ditemukan');
    $this->getJson('https://huhu.test/api/v1/pos/tables')->assertNotFound();
});

it('keeps player pages and public API on the main domain', function (): void {
    $this->get('https://huhu.test/')->assertOk()->assertSee('<meta name="hh-admin" content="https://admin.huhu.test">', false);
    $this->get('https://huhu.test/m/m1-k7q2')->assertOk();
    $this->getJson('https://huhu.test/api/v1/public/venue')->assertOk();
});

it('serves the cashier on the admin subdomain', function (): void {
    $this->get('https://admin.huhu.test/pos/meja')->assertOk()->assertSee('name="hh-admin"', false);
    $this->getJson('https://admin.huhu.test/api/v1/staff/status')->assertOk();
});

it('leaves everything on one domain when no admin address is set', function (): void {
    config(['huhuhaha.admin_url' => null]);

    $this->get('https://huhu.test/pos/meja')->assertOk()->assertDontSee('hh-admin', false);
    $this->getJson('https://huhu.test/api/v1/staff/status')->assertOk();
});
