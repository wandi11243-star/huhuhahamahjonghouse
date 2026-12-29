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
 * @param  array<mixed>  $answer
 * @return array<string, mixed>
 */
function tileJson(array $answer): array
{
    return ['choices' => [['message' => ['content' => "```json\n".json_encode($answer)."\n```"]]]];
}

/**
 * Jawaban baca ubin. Isi berupa kode, atau baris lengkap [angka pojok, gambar, kode].
 *
 * @param  list<string|list<string>>  $rows
 * @return array<string, mixed>
 */
function tileAnswer(array $rows): array
{
    return tileJson(['tiles' => array_map(fn (string|array $r): array => is_array($r) ? $r : ['', '', $r], $rows)]);
}

/**
 * @param  list<float>  $box
 * @return array<string, mixed>
 */
function tilePlace(string $up = 'top', array $box = [0, 0, 1, 1]): array
{
    return tileJson(['up' => $up, 'box' => $box]);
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
    // Ubin menghadap kiri dan hanya mengisi sebagian foto: foto dipotong lalu ditegakkan sebelum dibaca.
    $read = tileAnswer(['m9', 'm9', 'm9', 'm9', 'm9', 'x7', 'f2', 'f2', 'dr', 'p0']);
    Http::fake([TILE_CHAT => Http::sequence()->push(tilePlace('left', [0.25, 0.25, 0.75, 0.75]))->push(tilePlace())->push(tilePlace())->whenEmpty(Http::response($read))]);
    $this->postJson('/api/v1/play/tile-photo', ['photo' => tilePhotoData(3000, 1500)])->assertOk()
        ->assertExactJson(['data' => ['tiles' => ['m9', 'm9', 'm9', 'm9', 'f2', 'dr'], 'doubts' => [], 'checked' => true]]);
    $sizes = Http::recorded(fn (Request $r): bool => str_ends_with($r->url(), '/chat/completions') && $r->hasHeader('Authorization', 'Bearer sk-rahasia'))
        ->map(function (array $pair): array {
            // Foto pemain selalu gambar terakhir, setelah gambar contoh ubin.
            $url = collect($pair[0]->data()['messages'][0]['content'])->where('type', 'image_url')->last()['image_url']['url'];

            return array_slice((array) getimagesizefromstring((string) base64_decode(substr($url, strlen('data:image/jpeg;base64,')))), 0, 2);
        })->values()->all();
    expect($sizes)->toBe([...array_fill(0, 3, [768, 384]), ...array_fill(0, 7, [600, 1200])]);
    $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertOk();
    $this->postJson('/api/v1/play/tile-photo', ['photo' => 'data:image/jpeg;base64,eA=='])->assertStatus(422);
});

it('checks a selected tile with one small image and one upstream request', function (): void {
    tileKeyOn();
    Http::fake([TILE_CHAT => Http::response(tileAnswer(['s6']))]);
    memberLogin(financeMember('Lina'));

    $this->postJson('/api/v1/play/tile-photo', ['mode' => 'tile', 'photo' => tilePhotoData(384, 512)])
        ->assertOk()->assertExactJson(['data' => ['tile' => 's6']]);

    $requests = Http::recorded(fn (Request $request): bool => str_ends_with($request->url(), '/chat/completions'));
    expect($requests)->toHaveCount(1);
    $data = $requests->first()[0]->data();
    $images = collect($data['messages'][0]['content'])->where('type', 'image_url')->values();
    expect($images)->toHaveCount(1)
        ->and($data['max_tokens'])->toBeLessThan(200);
    $jpeg = base64_decode(substr($images[0]['image_url']['url'], strlen('data:image/jpeg;base64,')));
    expect(array_slice((array) getimagesizefromstring($jpeg), 0, 2))->toBe([192, 256]);
});

it('returns no suggestion for an ambiguous crop and does not retry an overloaded service', function (): void {
    tileKeyOn();
    Http::fake([TILE_CHAT => Http::sequence()->push(tileAnswer(['s6', 's9']))->pushStatus(503)]);

    $payload = ['mode' => 'tile', 'photo' => tilePhotoData(192, 256)];
    $this->postJson('/api/v1/pos/tile-photo', $payload)->assertOk()
        ->assertExactJson(['data' => ['tile' => null]]);
    $this->postJson('/api/v1/pos/tile-photo', $payload)->assertStatus(503);
    expect(Http::recorded(fn (Request $request): bool => str_ends_with($request->url(), '/chat/completions')))->toHaveCount(2);
});

it('trusts the picture over the code and takes the majority of three readings', function (): void {
    tileKeyOn();
    $sure = [['red 9', 'black 六 above red 萬', 'm9'], ['red 9', '9 green sticks, no red stick', 's9'], ['red 9', '9 sticks, middle column red', 's9'], ['black 4', 'red 冬, green plant', 's1'], ['red 9', '9 green rings, 3x3', 'p9'], ['red 7', '7 rings', 's7'], ['red 1', 'round medallion with writing', 'jk']];
    Http::fake([TILE_CHAT => Http::sequence()
        // Bacaan cepat tidak lengkap, jadi tidak dipercaya walau sama persis.
        ->push(tilePlace())->push(tilePlace())->push(tilePlace())->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))
        ->push(tileAnswer([...$sure, 'p1']))->push(tileAnswer([...$sure, 'p2']))->push(tileAnswer([...$sure, 'p1']))->push(tileAnswer(['m1']))
        // Dua bacaan pertama sama persis (urutannya boleh beda): sisanya tidak dipakai.
        ->push(tilePlace())->push(tilePlace())->push(tilePlace())->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))
        ->push(tileAnswer(['m1', 's6']))->push(tileAnswer(['s6', 'm1']))->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))
        ->push(tilePlace())->push(tilePlace())->push(tilePlace())->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))->push(tileAnswer(['p3']))
        ->push(tileAnswer(['m1', 's6']))->push(tileAnswer(['m1', 's8']))->push(tileAnswer(['m1', 'p3']))->push(tileAnswer(['p9']))]);

    $send = fn () => $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertOk()->json('data');
    expect($send())->toBe(['tiles' => ['m6', 's6', 's6', 's9', 'f4', 'p7', 'p1', 'p1'], 'doubts' => [], 'checked' => true]);
    expect($send())->toBe(['tiles' => ['m1', 's6'], 'doubts' => [], 'checked' => true]);
    // Tiga jawaban berbeda untuk satu ubin: yang mirip ditawarkan.
    expect($send())->toBe(['tiles' => ['m1', 's6'], 'doubts' => [['has' => 's6', 'maybe' => 's8']], 'checked' => true]);
});

it('uses two equal quick readings only when every tile fits its picture', function (): void {
    tileKeyOn();
    $quick = fn (array $rows): array => ['choices' => [['message' => ['content' => null, 'tool_calls' => [['function' => ['arguments' => json_encode(['tiles' => $rows])]]]]]]];
    $good = [...array_fill(0, 4, ['red 1', 'black 一 above red 萬', 'm1']), ...array_fill(0, 4, ['red 7', '7 rings', 'p7']), ...array_fill(0, 4, ['red 6', '6 green sticks', 's6']), ['red C', 'red 中', 'dr'], ['black E', 'black 東', 'we'], ['red 3', 'black 菊, green plant', 'f7']];
    Http::fake([TILE_CHAT => Http::sequence()->push(tilePlace())->push(tilePlace())->push(tilePlace())->push($quick($good))->push($quick($good))->push($quick($good))->whenEmpty(Http::response(tileAnswer(['dg'])))]);

    expect($this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertOk()->json('data.tiles'))->toBe(array_column($good, 2));
});

it('waits for the careful readings when a quick one contradicts itself', function (): void {
    tileKeyOn();
    $rows = [...array_fill(0, 4, ['red 1', 'black 一 above red 萬', 'm1']), ...array_fill(0, 4, ['red 7', '7 sticks: 3 green, 4 red', 's7']), ...array_fill(0, 4, ['red 6', '6 green sticks', 's6']), ['red C', 'red 中', 'dr'], ['black E', 'black 東', 'we']];
    $quick = tileAnswer($rows);
    Http::fake([TILE_CHAT => Http::sequence()->push(tilePlace())->push(tilePlace())->push(tilePlace())->push($quick)->push($quick)->push($quick)->whenEmpty(Http::response(tileAnswer(['dg'])))]);

    expect($this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()])->assertOk()->json('data.tiles'))->toBe(['dg']);
});

it('tries again when the model is busy and explains failures', function (): void {
    tileKeyOn();
    $busy = ['error' => ['code' => 'upstream_rate_limited']];
    Http::fake([TILE_CHAT => Http::sequence()
        // Arah tidak terjawab dan bacaan lain tetap gagal: satu bacaan yang ada dipakai, ditandai belum dicek ulang.
        ->push(tileJson([]))->push(tileJson([]))->push(tileJson(['up' => 'miring', 'box' => ['a']]))
        ->push($busy, 429)->push($busy, 429)->push($busy, 429)->push($busy, 429)->push($busy, 429)->push($busy, 429)->push($busy, 429)
        ->push($busy, 429)->push($busy, 429)->push($busy, 429)->push($busy, 429)->push(tileAnswer(['dr']))->push($busy, 429)->push($busy, 429)
        ->push(['error' => ['code' => 'insufficient_balance']], 402)->push(['error' => ['code' => 'insufficient_balance']], 402)->push(['error' => ['code' => 'insufficient_balance']], 402)
        ->push(tilePlace())->push(tilePlace())->push(tilePlace())->push(tileJson([]))->push(tileJson([]))->push(tileJson([]))->push(tileJson([]))->push(tileJson([]))->push(tileJson([]))->push(tileJson([]))]);

    $send = fn () => $this->postJson('/api/v1/pos/tile-photo', ['photo' => tilePhotoData()]);
    $send()->assertOk()->assertExactJson(['data' => ['tiles' => ['dr'], 'doubts' => [], 'checked' => false]]);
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
