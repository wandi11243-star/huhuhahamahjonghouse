<?php

declare(strict_types=1);

namespace App\Modules\Member\Services;

use App\Auth\PinHasher;
use App\Exceptions\DomainFail;
use App\Models\Member;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * Pendaftaran member baru. Isian sudah tervalidasi oleh FormRequest; di sini hanya menjaga keunikan
 * dan membuat kode member.
 */
class MemberRegistrar
{
    /** Tanpa huruf yang mirip angka (O/0, I/1), supaya mudah disebut ke kasir. */
    private const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function __construct(private readonly PinHasher $hasher) {}

    /**
     * @param  array{name: string, nickname: string, phone: string, pin: string}  $data  phone sudah dinormalisasi
     *
     * @throws DomainFail 409 bila nomor HP atau nama panggilan sudah dipakai
     */
    public function register(array $data): Member
    {
        if (Member::query()->where('phone', $data['phone'])->exists()) {
            throw DomainFail::conflict('Nomor HP ini sudah terdaftar. Silakan masuk.');
        }
        if (Member::query()->where('nickname', $data['nickname'])->exists()) {
            throw DomainFail::conflict('Nama panggilan sudah dipakai. Pilih yang lain.');
        }

        $now = now();

        try {
            return Member::query()->create([
                'name' => $data['name'],
                'nickname' => $data['nickname'],
                'phone' => $data['phone'],
                'member_code' => $this->uniqueCode(),
                'pin_hash' => $this->hasher->make($data['pin']),
                'agreed_at' => $now,
                'created_at' => $now,
            ]);
        } catch (UniqueConstraintViolationException) {
            // Dua pendaftaran bersamaan dengan data yang sama: yang kedua kalah di batas unik database.
            throw DomainFail::conflict('Nomor HP atau nama panggilan sudah dipakai.');
        }
    }

    private function uniqueCode(): string
    {
        do {
            $code = '';
            for ($i = 0; $i < 6; $i++) {
                $code .= self::CODE_CHARS[random_int(0, strlen(self::CODE_CHARS) - 1)];
            }
        } while (Member::query()->where('member_code', $code)->exists());

        return $code;
    }
}
