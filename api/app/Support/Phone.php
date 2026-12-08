<?php

declare(strict_types=1);

namespace App\Support;

final class Phone
{
    /**
     * Nomor HP Indonesia dalam bentuk 62xxxxxxxxxx (tanpa spasi, tanda hubung, atau plus).
     */
    public static function normalize(?string $raw): string
    {
        $digits = preg_replace('/\D/', '', (string) $raw) ?? '';

        if (str_starts_with($digits, '0')) {
            return '62'.substr($digits, 1);
        }
        if (str_starts_with($digits, '8')) {
            return '62'.$digits;
        }

        return $digits;
    }

    public static function isValid(string $normalized): bool
    {
        return (bool) preg_match('/^62\d{8,13}$/', $normalized);
    }
}
