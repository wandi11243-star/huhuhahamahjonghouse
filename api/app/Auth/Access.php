<?php

declare(strict_types=1);

namespace App\Auth;

use App\Enums\StaffRole;
use App\Models\Staff;
use Illuminate\Support\Facades\DB;

/**
 * Hak akses per menu untuk peran buatan pemilik. Tingkatnya: 0 tidak bisa, 1 lihat saja, 2 kelola.
 *
 * Pemilik selalu kelola semua. Staf dengan peran bawaan (kasir atau lantai, tanpa peran buatan) tidak dibatasi di sini;
 * batasannya tetap dari middleware kasir dan pemilik seperti sebelumnya. Akun staf hanya bisa diatur pemilik.
 */
final class Access
{
    public const NONE = 0;

    public const VIEW = 1;

    public const MANAGE = 2;

    /** Kunci menu dan namanya. Kuncinya sama dengan AREAS di web/app/utils/access.ts. */
    public const AREAS = [
        'meja' => 'Meja & kasir',
        'pesanan' => 'Pesanan & dapur',
        'reservasi' => 'Reservasi & antrian',
        'game' => 'Game & acara',
        'peringkat' => 'Peringkat',
        'aturan' => 'Aturan main',
        'member' => 'Member',
        'loyalty' => 'Poin, hadiah & voucher',
        'tutup' => 'Tutup kasir',
        'laporan' => 'Laporan & keuangan',
        'cek' => 'Perlu dicek',
        'harga' => 'Harga, menu & tetangga',
        'pengaturan' => 'Pengaturan',
    ];

    /**
     * Izin peran buatan staf ini, atau null bila pemilik atau peran bawaan.
     *
     * @return array<string, int>|null
     */
    public static function perms(Staff $staff): ?array
    {
        if ($staff->role === StaffRole::Owner->value || $staff->role_id === null) {
            return null;
        }
        $raw = DB::table('staff_roles')->where('id', (int) $staff->role_id)->value('perms');

        return self::clean($raw === null ? [] : (array) json_decode((string) $raw, true));
    }

    public static function level(Staff $staff, string $area): int
    {
        $perms = self::perms($staff);

        return $perms === null ? self::MANAGE : ($perms[$area] ?? self::NONE);
    }

    /**
     * Izin dari luar dirapikan: hanya kunci menu yang dikenal, nilai 0 sampai 2.
     *
     * @param  array<array-key, mixed>  $raw
     * @return array<string, int>
     */
    public static function clean(array $raw): array
    {
        $out = [];
        foreach (array_keys(self::AREAS) as $key) {
            $out[$key] = max(self::NONE, min(self::MANAGE, (int) ($raw[$key] ?? 0)));
        }

        return $out;
    }
}
