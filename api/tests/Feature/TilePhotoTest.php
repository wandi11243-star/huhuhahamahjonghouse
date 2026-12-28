<?php

declare(strict_types=1);

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

const TILE_CHAT = 'api.nusarouter.com/v1/chat/completions';
const TILE_VERIFY = 'api.nusarouter.com/v1/keys/verify';

beforeEach(function (): void {
    Http::preventStrayRequests();
    config(['services.nusarouter.retry_seconds' => 0]);
});

function tilePhotoData(int $w = 800, int $h = 600): string
{
    ob_start();
    imagejpeg(imagecreatetruecolor($w, $h));

    return 'data:image/jpeg;base64,'.base64_encode((string) ob_get_clean());
}

/**
 * @param  list<string>  $codes
 * @return array<string, mixed>
 */
function tileAnswer(array $codes): array
{
    return ['choices' => [['message' => ['content' => "```json\n".json_encode(['tiles' => array_map(fn (string $c): array => ['terlihat', $c], $codes)])."\n```"]]]];
}

function tileKeyOn(): void
{
    Http::fake([TILE_VERIFY => Http::response(['status' => 'valid', 'key' => ['spend_limit' => null], 'account' => ['balance_usd' => 5.3677]])]);
    financeActAs(financeStaff('owner', 'Pemilik'));
    test()->postJson('/api/v1/pos/settings/vision', ['key' => 'sk-rahasia'])->assertOk();
}

it('stores the key encrypted and never sends it back', function (): void {
    $this->getJson('/api/v1/public/venue')->assertJsonPath('data.tile_photo', false);
    tileKeyOn();

    $this->getJson('/api/v1/pos/settings/vision')->assertOk()->assertExactJson(['data' => ['on' => true, 'balance' => 5.37, 'limited' => false]]);
    $stored = (string) DB::table('settings')->where('name', 'vision_key')->value('value');
    expect($stored)->not->toBe('')->not->toContain('sk-rahasia');
    expect($this->getJson('/api/v1/pos/settings')->assertOk()->json('data'))->not->toHaveKey('vision_key');
    $this->getJson('/api/v1/public/venue')->assertJsonPath('data.tile_photo', true);
    expect(DB::table('audit_log')->where('detail', 'like', '%sk-rahasia%')->exists())->toBeFalse();

    $this->postJson('/api/v1/pos/settings/vision', ['key' => ''])->assertOk()->assertJsonPath('data.on', false);
    $this->getJson('/api/v1/public/venue')->assertJsonPath('data.tile_photo', false);
});

it('refuses an unknown key and anyone but the owner', function (): void {
    Http::fake([TILE_VERIFY => Http::response(['error' => ['code' => 'invalid_api_key']], 401)]);
    financeActAs(financeStaff('owner', 'Pemilik'));
    $this->postJson('/api/v1/pos/settings/vision', ['key' => 'sk-salah'])->assertStatus(422);
    expect(DB::table('settings')->where('name', 'vision_key')->exists())->toBeFalse();

    financeActAs(financeStaff('kasir', 'Sari'));
    $this->getJson('/api/v1/pos/settings/vision')->assertForbidden();
    $this->postJson('/api/v1/pos/settings/vision', ['key' => 'sk-x'])->assertForbidden();
});

it('reads tiles from a photo and drops anything that cannot be a tile', function (): void {
    $this->postJson('/api/v1/play/tile-photo', ['photo' => tilePhotoData()])->assertUnauthorized();
    $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertUnauthorized();
    memberLogin(financeMember('Lina'));
    $this->postJson('/api/v1/play/tile-photo', ['photo' => tilePhotoData()])->assertStatus(409);

    tileKeyOn();
    Http::fake([TILE_CHAT => Http::response(tileAnswer(['m9', 'm9', 'm9', 'm9', 'm9', 'x7', 'f2', 'f2', 'dr', 'p0']))]);
    $this->postJson('/api/v1/play/tile-photo', ['photo' => tilePhotoData(3000, 1500)])->assertOk()
        ->assertExactJson(['data' => ['tiles' => ['m9', 'm9', 'm9', 'm9', 'f2', 'dr'], 'doubts' => [], 'checked' => true]]);
    $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertOk();

    Http::assertSent(function (Request $r): bool {
        if (! str_ends_with($r->url(), '/chat/completions')) {
            return false;
        }
        $url = $r->data()['messages'][0]['content'][0]['image_url']['url'];
        $size = getimagesizefromstring((string) base64_decode(substr($url, strlen('data:image/jpeg;base64,'))));

        return $r->hasHeader('Authorization', 'Bearer sk-rahasia') && $size[0] === 1568 && $size[1] === 784;
    });
    $this->postJson('/api/v1/play/tile-photo', ['photo' => 'data:image/jpeg;base64,eA=='])->assertStatus(422);
});

it('tries again when the model is busy and explains failures', function (): void {
    tileKeyOn();
    Http::fake([TILE_CHAT => Http::sequence()
        ->push(['error' => ['code' => 'upstream_rate_limited']], 429)->push(tileAnswer(['m6', 'f7', 'p1', 'p1']))->push(tileAnswer(['m9', 'p1', 'f3']))
        ->push(['error' => ['code' => 'upstream_rate_limited']], 429)->push(tileAnswer(['dr']))->push(['error' => ['code' => 'upstream_rate_limited']], 429)
        ->push(['error' => ['code' => 'insufficient_balance']], 402)->push(['error' => ['code' => 'insufficient_balance']], 402)
        ->push(['choices' => [['message' => ['content' => 'maaf']]]])->push(['choices' => [['message' => ['content' => '']]]])]);

    $send = fn () => $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()]);
    // Bacaan pertama diulang karena penuh, lalu bedanya dengan bacaan kedua ditanyakan.
    $first = $send()->assertOk()->json('data');
    expect($first['tiles'])->toBe(['m9', 'p1', 'f3']);
    expect($first['doubts'])->toBe([['has' => 'm9', 'maybe' => 'm6'], ['has' => 'f3', 'maybe' => 'f7'], ['has' => null, 'maybe' => 'p1']]);
    // Satu arah tetap gagal: hasil arah lainnya dipakai, ditandai belum dicek dua kali.
    $send()->assertOk()->assertJsonPath('data.tiles', ['dr'])->assertJsonPath('data.checked', false);
    expect($send()->assertStatus(503)->json('error.message'))->toContain('Saldo');
    $send()->assertStatus(422)->assertJsonPath('error.code', 'foto_tidak_terbaca');
});

it('limits photos per account', function (): void {
    tileKeyOn();
    Http::fake([TILE_CHAT => Http::response(tileAnswer(['dr']))]);
    foreach (range(1, 10) as $i) {
        $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertOk();
    }
    $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertStatus(429);
});
