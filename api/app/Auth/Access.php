<?php

declare(strict_types=1);

namespace App\Auth;

use App\Enums\StaffRole;
use App\Models\Staff;
use Illuminate\Support\Facades\DB;

/**
 * Hak akses per menu untuk peran buatan pemilik. Tingkatnya: 0 tidak bisa, 1 lihat saja, 2 kelola.
 *
 * Pemilik selalu kelola semua. Peran bawaan (kasir atau lantai) hanya dibatasi di menu yang diubah pemilik; menu
 * lain tetap memakai batas dari middleware kasir dan pemilik. Akun staf hanya bisa diatur pemilik.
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

    /** Menu uang: hanya untuk peran yang boleh pegang uang, karena server menolak staf lantai di sana. */
    public const MONEY_AREAS = ['tutup', 'laporan'];

    /**
     * Izin staf ini. Peran buatan: lengkap semua menu. Peran bawaan: hanya menu yang diubah pemilik.
     * null bila pemilik atau peran bawaan yang tidak diubah.
     *
     * @return array<string, int>|null
     */
    public static function perms(Staff $staff): ?array
    {
        if ($staff->role === StaffRole::Owner->value) {
            return null;
        }
        if ($staff->role_id === null) {
            $changed = self::builtin((string) $staff->role);

            return $changed === [] ? null : $changed;
        }
        $raw = DB::table('staff_roles')->where('id', (int) $staff->role_id)->value('perms');

        return self::clean($raw === null ? [] : (array) json_decode((string) $raw, true), (string) $staff->role);
    }

    public static function level(Staff $staff, string $area): int
    {
        $perms = self::perms($staff);

        return $perms[$area] ?? ($staff->role_id === null || $perms === null ? self::MANAGE : self::NONE);
    }

    /**
     * Tingkat untuk hal yang aslinya khusus pemilik: staf lain hanya boleh bila izinnya diberikan dengan jelas.
     */
    public static function ownerLevel(Staff $staff, string $area): int
    {
        if ($staff->role === StaffRole::Owner->value) {
            return self::MANAGE;
        }

        return self::perms($staff)[$area] ?? self::NONE;
    }

    /**
     * Menu yang diubah pemilik untuk satu peran bawaan.
     *
     * @return array<string, int>
     */
    public static function builtin(string $role): array
    {
        $raw = DB::table('builtin_role_perms')->where('role', $role)->value('perms');

        return $raw === null ? [] : self::changed((array) json_decode((string) $raw, true), $role);
    }

    /**
     * Seperti clean(), tetapi menu yang tidak disebut tetap tidak ada (mengikuti bawaan).
     *
     * @param  array<array-key, mixed>  $raw
     * @return array<string, int>
     */
    public static function changed(array $raw, string $role): array
    {
        $out = array_intersect_key(self::clean($raw, $role), $raw);

        return $role === StaffRole::Floor->value ? array_diff_key($out, array_flip(self::MONEY_AREAS)) : $out;
    }

    /**
     * Izin dari luar dirapikan: hanya kunci menu yang dikenal, nilai 0 sampai 2.
     * Peran tanpa uang tidak mendapat menu uang.
     *
     * @param  array<array-key, mixed>  $raw
     * @return array<string, int>
     */
    public static function clean(array $raw, string $base = 'kasir'): array
    {
        $out = [];
        foreach (array_keys(self::AREAS) as $key) {
            $blocked = $base === StaffRole::Floor->value && in_array($key, self::MONEY_AREAS, true);
            $out[$key] = $blocked ? self::NONE : max(self::NONE, min(self::MANAGE, (int) ($raw[$key] ?? 0)));
        }

        return $out;
    }
}
