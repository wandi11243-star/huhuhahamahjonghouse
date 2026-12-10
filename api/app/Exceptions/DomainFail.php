<?php

declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;

/**
 * Kegagalan aturan bisnis yang pesannya boleh dibaca pengguna (PIN salah, saldo kurang, dst).
 * Dirender menjadi {"error": {"code", "message"}} dengan status HTTP yang sama (lihat bootstrap/app.php).
 */
class DomainFail extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 400, public readonly string $errorCode = 'gagal')
    {
        parent::__construct($message);
    }

    public static function notLoggedIn(): self
    {
        return new self('Masuk dulu untuk melanjutkan.', 401, 'belum_masuk');
    }

    public static function forbidden(string $message = 'Anda tidak punya akses.'): self
    {
        return new self($message, 403, 'dilarang');
    }

    public static function notFound(string $message = 'Data tidak ditemukan.'): self
    {
        return new self($message, 404, 'tidak_ditemukan');
    }

    public static function conflict(string $message): self
    {
        return new self($message, 409, 'bentrok');
    }
}
