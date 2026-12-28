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

    /**
     * Gambar ulang sebagai JPEG dengan sisi terpanjang $side, supaya data lokasi dan isi selain gambar hilang.
     * Bisa dipotong ke $box dulu (kiri, atas, kanan, bawah; pecahan 0 sampai 1), lalu diputar $turn derajat berlawanan jarum jam.
     *
     * @param  array{float, float, float, float}  $box
     */
    public static function redraw(string $raw, int $side, array $box = [0.0, 0.0, 1.0, 1.0], int $turn = 0): string
    {
        $src = @imagecreatefromstring($raw);
        if ($src === false) {
            throw self::invalid();
        }
        $x = (int) round($box[0] * imagesx($src));
        $y = (int) round($box[1] * imagesy($src));
        $cw = max(1, (int) round(($box[2] - $box[0]) * imagesx($src)));
        $ch = max(1, (int) round(($box[3] - $box[1]) * imagesy($src)));
        $k = min(1, $side / max($cw, $ch));
        $w = max(1, (int) round($cw * $k));
        $h = max(1, (int) round($ch * $k));
        $out = imagecreatetruecolor($w, $h);
        imagefill($out, 0, 0, (int) imagecolorallocate($out, 255, 255, 255));
        imagecopyresampled($out, $src, 0, 0, $x, $y, $w, $h, $cw, $ch);
        if ($turn !== 0) {
            $out = imagerotate($out, $turn, 0) ?: $out;
        }
        ob_start();
        imagejpeg($out, null, 88);

        return (string) ob_get_clean();
    }

    public static function invalid(): DomainFail
    {
        return new DomainFail('Foto tidak bisa dibaca. Pakai JPG, PNG, atau WebP.', 422, 'validasi');
    }
}
