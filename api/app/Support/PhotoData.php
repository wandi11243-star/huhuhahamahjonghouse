<?php

declare(strict_types=1);

namespace App\Support;

use App\Exceptions\DomainFail;

/**
 * Foto kiriman dari HP (data URI). Hanya JPG, PNG, atau WebP yang ukurannya wajar.
 */
class PhotoData
{
    private const MAX_BYTES = 2_000_000;

    private const MAX_SIDE = 4000;

    public static function decode(string $dataUrl): string
    {
        if (! preg_match('#\Adata:image/(?:jpeg|png|webp);base64,#', $dataUrl, $m)) {
            throw self::invalid();
        }
        $raw = base64_decode(substr($dataUrl, strlen($m[0])), true);
        $info = $raw === false || $raw === '' || strlen($raw) > self::MAX_BYTES ? false : @getimagesizefromstring($raw);
        if ($raw === false || $info === false || $info[0] < 64 || $info[1] < 64 || max($info[0], $info[1]) > self::MAX_SIDE
            || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw self::invalid();
        }

        return $raw;
    }

    /** Gambar ulang sebagai JPEG dengan sisi terpanjang $side (bisa diputar 180 derajat), supaya data lokasi dan isi selain gambar hilang. */
    public static function redraw(string $raw, int $side, bool $flip = false): string
    {
        $src = @imagecreatefromstring($raw);
        if ($src === false) {
            throw self::invalid();
        }
        $k = min(1, $side / max(imagesx($src), imagesy($src)));
        $w = max(1, (int) round(imagesx($src) * $k));
        $h = max(1, (int) round(imagesy($src) * $k));
        $out = imagecreatetruecolor($w, $h);
        imagefill($out, 0, 0, (int) imagecolorallocate($out, 255, 255, 255));
        imagecopyresampled($out, $src, 0, 0, 0, 0, $w, $h, imagesx($src), imagesy($src));
        if ($flip) {
            imageflip($out, IMG_FLIP_BOTH);
        }
        ob_start();
        imagejpeg($out, null, 85);

        return (string) ob_get_clean();
    }

    public static function invalid(): DomainFail
    {
        return new DomainFail('Foto tidak bisa dibaca. Pakai JPG, PNG, atau WebP.', 422, 'validasi');
    }
}
