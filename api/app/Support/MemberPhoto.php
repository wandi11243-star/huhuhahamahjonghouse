<?php

declare(strict_types=1);

namespace App\Support;

use App\Exceptions\DomainFail;
use App\Models\Member;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Foto profil member. Kolom `members.avatar` berisi nama ubin ("chun") atau kode foto ("f-" + 14 huruf acak),
 * jadi foto ikut tampil di semua tempat yang sudah memakai avatar: ranking, meja, kasir, dan papan TV.
 * Gambar selalu digambar ulang di server, sehingga data lokasi dan isi selain gambar ikut hilang.
 */
class MemberPhoto
{
    public const PREFIX = 'f-';

    public const SIZE = 480;

    public function save(Member $member, string $dataUrl): void
    {
        $jpeg = $this->redraw(PhotoData::decode($dataUrl));
        $code = self::PREFIX.Str::lower(Str::random(14));
        if (! Storage::disk('local')->put($this->path($code), $jpeg)) {
            throw new DomainFail('Foto belum bisa disimpan. Coba lagi.', 500, 'simpan_foto');
        }
        $this->change($member, $code);
    }

    /** Ganti avatar (ubin atau foto) dan buang file foto yang lama. */
    public function change(Member $member, string $avatar): void
    {
        $old = (string) $member->avatar;
        $member->update(['avatar' => $avatar]);
        if ($old !== $avatar && str_starts_with($old, self::PREFIX)) {
            Storage::disk('local')->delete($this->path($old));
        }
    }

    public function read(string $code): ?string
    {
        return Storage::disk('local')->get($this->path($code));
    }

    private function path(string $code): string
    {
        return "avatars/{$code}.jpg";
    }

    /** Potong persegi dari tengah, kecilkan, dan simpan ulang sebagai JPEG. */
    private function redraw(string $raw): string
    {
        $src = @imagecreatefromstring($raw);
        if ($src === false) {
            throw PhotoData::invalid();
        }
        $side = min(imagesx($src), imagesy($src));
        $out = imagecreatetruecolor(self::SIZE, self::SIZE);
        imagefill($out, 0, 0, (int) imagecolorallocate($out, 255, 255, 255));
        imagecopyresampled($out, $src, 0, 0, intdiv(imagesx($src) - $side, 2), intdiv(imagesy($src) - $side, 2), self::SIZE, self::SIZE, $side, $side);
        ob_start();
        imagejpeg($out, null, 85);

        return (string) ob_get_clean();
    }
}
