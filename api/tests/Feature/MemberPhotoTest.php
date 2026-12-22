<?php

declare(strict_types=1);

use App\Modules\Venue\Services\SettingsService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    Storage::fake('local');
});

function photoData(int $w = 600, int $h = 400): string
{
    $img = imagecreatetruecolor($w, $h);
    ob_start();
    imagepng($img);

    return 'data:image/png;base64,'.base64_encode((string) ob_get_clean());
}

it('stores a redrawn square photo, shows it publicly, and replaces the old file', function (): void {
    $member = financeMember('Lina');
    memberLogin($member);

    $first = $this->postJson('/api/v1/member/photo', ['photo' => photoData()])->assertOk()->json('data.avatar');
    expect($first)->toMatch('/\Af-[a-z0-9]{14}\z/');
    $res = $this->get("/api/v1/public/photo/{$first}.jpg")->assertOk()->assertHeader('Content-Type', 'image/jpeg');
    $size = getimagesizefromstring($res->getContent());
    expect([$size[0], $size[1], $size['mime']])->toBe([480, 480, 'image/jpeg']);
    $this->getJson('/api/v1/public/player/Lina')->assertOk()->assertJsonPath('data.avatar', $first);

    $second = $this->postJson('/api/v1/member/photo', ['photo' => photoData(300, 300)])->assertOk()->json('data.avatar');
    expect($second)->not->toBe($first);
    $this->get("/api/v1/public/photo/{$first}.jpg")->assertNotFound();

    $this->postJson('/api/v1/member/avatar', ['avatar' => 'hatsu'])->assertOk()->assertJsonPath('data.avatar', 'hatsu');
    Storage::disk('local')->assertDirectoryEmpty('avatars');
});

it('refuses anything that is not a readable photo', function (string $photo): void {
    memberLogin(financeMember('Lina'));
    $this->postJson('/api/v1/member/photo', ['photo' => $photo])->assertStatus(422);
    Storage::disk('local')->assertDirectoryEmpty('avatars');
})->with([
    'svg' => ['data:image/svg+xml;base64,PHN2Zy8+'],
    'bukan gambar' => ['data:image/jpeg;base64,'.base64_encode('<?php echo 1;')],
    'terlalu kecil' => fn () => photoData(10, 10),
    'kosong' => [''],
]);

it('needs a member session to upload and lets staff who manage members remove a photo', function (): void {
    $this->postJson('/api/v1/member/photo', ['photo' => photoData()])->assertUnauthorized();
    $member = financeMember('Lina');
    memberLogin($member);
    $code = $this->postJson('/api/v1/member/photo', ['photo' => photoData()])->assertOk()->json('data.avatar');
    $this->postJson("/api/v1/pos/members/{$member->id}/photo/remove")->assertUnauthorized();

    financeActAs(financeStaff('kasir', 'Sari'));
    $this->postJson("/api/v1/pos/members/{$member->id}/photo/remove")->assertOk();
    expect($member->fresh()->avatar)->toBe('chun');
    $this->get("/api/v1/public/photo/{$code}.jpg")->assertNotFound();
});

it('sends the chosen TV theme and rotates it every business day when asked', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    $theme = fn () => $this->getJson('/api/v1/public/tv')->assertOk()->json('data.theme');
    expect($theme())->toBe('klasik');

    $this->postJson('/api/v1/pos/settings', ['tv_theme' => 'pink'])->assertStatus(422);
    $this->postJson('/api/v1/pos/settings', ['tv_theme' => 'panggung'])->assertOk();
    expect($theme())->toBe('panggung');

    $this->postJson('/api/v1/pos/settings', ['tv_rotate' => 1])->assertOk();
    $seen = [];
    foreach ([1, 2, 3] as $d) {
        Carbon::setTestNow("2026-12-0{$d} 08:00:00");
        $this->app->forgetInstance(SettingsService::class);
        $seen[] = app(SettingsService::class)->tvTheme();
    }
    Carbon::setTestNow();
    expect(collect($seen)->sort()->values()->all())->toBe(['klasik', 'neon', 'panggung']);
});
