<?php

declare(strict_types=1);

namespace App\Modules\Admin\Services;

use App\Auth\Access;
use App\Auth\PinHasher;
use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use App\Support\Phone;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Akun staf: daftar, tambah, ubah peran, ganti password dan PIN, nonaktifkan. Mengganti password atau PIN otomatis mengeluarkan sesi lama.
 * Pemilik boleh lebih dari satu. Akun yang sedang dipakai tidak bisa menurunkan perannya sendiri atau menonaktifkan dirinya,
 * jadi selalu ada minimal satu pemilik aktif.
 */
class StaffAdmin
{
    public function __construct(private readonly PinHasher $hasher, private readonly AuditLogger $audit) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(): array
    {
        return DB::table('staff')->orderByDesc('active')->orderBy('id')->get(['id', 'name', 'username', 'role', 'role_id', 'phone', 'supervisor', 'active', DB::raw('password_hash IS NOT NULL AS has_password')])
            ->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * Peran buatan pemilik beserta izinnya dan jumlah staf yang memakainya, serta menu yang diubah di peran bawaan.
     *
     * @return array{areas: array<string, string>, roles: list<array<string, mixed>>, builtin: array<string, object>}
     */
    public function roles(): array
    {
        $used = DB::table('staff')->whereNotNull('role_id')->groupBy('role_id')->pluck(DB::raw('COUNT(*)'), 'role_id');
        $roles = DB::table('staff_roles')->orderBy('name')->get()->map(fn (object $r): array => [
            'id' => (int) $r->id, 'name' => $r->name, 'base' => $r->base,
            'perms' => Access::clean((array) json_decode((string) $r->perms, true), (string) $r->base), 'staff' => (int) ($used[$r->id] ?? 0),
        ])->all();

        return ['areas' => Access::AREAS, 'roles' => $roles, 'builtin' => ['kasir' => (object) Access::builtin('kasir'), 'floor' => (object) Access::builtin('floor')]];
    }

    /**
     * Mengubah izin menu peran bawaan. Menu yang tidak disebut kembali mengikuti bawaan.
     *
     * @param  array<array-key, mixed>  $perms
     */
    public function saveBuiltin(string $role, array $perms, int $actingId): void
    {
        $changed = Access::changed($perms, $role);
        DB::transaction(function () use ($role, $changed, $actingId): void {
            if ($changed === []) {
                DB::table('builtin_role_perms')->where('role', $role)->delete();
            } else {
                DB::table('builtin_role_perms')->updateOrInsert(['role' => $role], ['perms' => json_encode($changed), 'updated_at' => now()]);
            }
            $this->audit->record('ubah_peran', $role === 'floor' ? 'Staf lantai' : 'Kasir', $actingId);
        });
    }

    /**
     * @param  array{id?: int|null, name: string, base: string, perms: array<array-key, mixed>}  $x
     */
    public function saveRole(array $x, int $actingId): int
    {
        $name = trim($x['name']);
        if (mb_strlen($name) < 2) {
            throw new DomainFail('Isi nama peran.', 422, 'validasi');
        }
        if (in_array(mb_strtolower($name), ['pemilik', 'kasir', 'lantai', 'staf lantai'], true)) {
            throw DomainFail::conflict('Nama itu dipakai peran bawaan. Pakai nama lain.');
        }
        $base = $x['base'] === 'floor' ? 'floor' : 'kasir';
        $perms = json_encode(Access::clean($x['perms'], $base));

        return DB::transaction(function () use ($x, $name, $base, $perms, $actingId): int {
            if (DB::table('staff_roles')->where('name', $name)->where('id', '!=', (int) ($x['id'] ?? 0))->exists()) {
                throw DomainFail::conflict('Nama peran itu sudah dipakai.');
            }
            if (! empty($x['id'])) {
                $updated = DB::table('staff_roles')->where('id', $x['id'])->update(['name' => $name, 'base' => $base, 'perms' => $perms, 'updated_at' => now()]);
                if ($updated === 0 && ! DB::table('staff_roles')->where('id', $x['id'])->exists()) {
                    throw DomainFail::notFound('Peran tidak ditemukan.');
                }
                // Dasar peran ikut ke stafnya: kasir boleh pegang uang, lantai tidak.
                DB::table('staff')->where('role_id', $x['id'])->update(['role' => $base]);
                $id = (int) $x['id'];
            } else {
                $id = (int) DB::table('staff_roles')->insertGetId(['name' => $name, 'base' => $base, 'perms' => $perms, 'created_at' => now(), 'updated_at' => now()]);
            }
            $this->audit->record('ubah_peran', $name, $actingId);

            return $id;
        });
    }

    /** Peran dihapus: stafnya kembali ke peran bawaan sesuai dasarnya. */
    public function deleteRole(int $id, int $actingId): void
    {
        DB::transaction(function () use ($id, $actingId): void {
            $role = DB::table('staff_roles')->where('id', $id)->lockForUpdate()->first() ?? throw DomainFail::notFound('Peran tidak ditemukan.');
            DB::table('staff')->where('role_id', $id)->update(['role_id' => null, 'role' => $role->base]);
            DB::table('staff_roles')->where('id', $id)->delete();
            $this->audit->record('hapus_peran', (string) $role->name, $actingId);
        });
    }

    /**
     * Peran bawaan atau peran buatan yang dipilih untuk staf. Peran buatan menentukan dasar kasir atau lantai.
     *
     * @return array{0: string, 1: int|null}
     */
    private function pickRole(?string $role, mixed $roleId): array
    {
        if ($roleId !== null && $roleId !== '' && (int) $roleId > 0) {
            $base = DB::table('staff_roles')->where('id', (int) $roleId)->value('base') ?? throw DomainFail::notFound('Peran tidak ditemukan.');

            return [(string) $base, (int) $roleId];
        }

        return [in_array($role, ['owner', 'kasir', 'floor'], true) ? $role : 'kasir', null];
    }

    /**
     * @param  array{id?: int|null, name?: string|null, username?: string|null, password?: string|null, role?: string|null, role_id?: int|null, pin?: string|null, active?: bool|null, phone?: string|null, supervisor?: bool|null}  $x
     */
    public function save(array $x, int $actingId): void
    {
        $pin = $x['pin'] ?? null;
        if ($pin !== null && $pin !== '' && ! PinHasher::isValid($pin)) {
            throw new DomainFail('PIN harus 6 angka.', 422, 'validasi');
        }
        $password = (string) ($x['password'] ?? '');
        DB::transaction(function () use ($x, $actingId, $pin, $password): void {
            if (! empty($x['id'])) {
                $cur = DB::table('staff')->where('id', $x['id'])->lockForUpdate()->first() ?? throw DomainFail::notFound('Staf tidak ditemukan.');
                if (($x['active'] ?? true) === false && (int) $cur->id === $actingId) {
                    throw DomainFail::conflict('Akun yang sedang dipakai tidak bisa dinonaktifkan.');
                }
                $name = trim((string) ($x['name'] ?? $cur->name));
                $this->assertNameFree($name, (int) $cur->id);
                $username = $x['username'] ?? $cur->username;
                $this->assertUsernameFree($username, (int) $cur->id);
                [$role, $roleId] = array_key_exists('role', $x) || array_key_exists('role_id', $x)
                    ? $this->pickRole($x['role'] ?? null, $x['role_id'] ?? null)
                    : [(string) $cur->role, $cur->role_id === null ? null : (int) $cur->role_id];
                $isOwner = $role === 'owner';
                if ($cur->role === 'owner' && ! $isOwner && (int) $cur->id === $actingId) {
                    throw DomainFail::conflict('Akun yang sedang dipakai tidak bisa melepas peran pemilik. Minta pemilik lain yang mengubahnya.');
                }
                $hadPin = $cur->role === 'owner' || (bool) $cur->supervisor;
                $wantsPin = $isOwner || ($x['supervisor'] ?? false);
                if ($wantsPin && ! $hadPin && ($pin === null || $pin === '')) {
                    throw new DomainFail(($isOwner ? 'Pemilik' : 'Supervisor').' perlu PIN 6 angka untuk menyetujui.', 422, 'validasi');
                }
                DB::table('staff')->where('id', $cur->id)->update([
                    'name' => $name, 'username' => $username, 'role' => $role, 'role_id' => $roleId, 'phone' => isset($x['phone']) && $x['phone'] !== '' ? Phone::normalize($x['phone']) : ($x['phone'] ?? $cur->phone),
                    'supervisor' => $isOwner ? true : ($x['supervisor'] ?? (bool) $cur->supervisor), 'active' => ($x['active'] ?? true) !== false,
                ]);
                if ($pin !== null && $pin !== '') {
                    DB::table('staff')->where('id', $cur->id)->update(['pin_hash' => $this->hasher->make($pin), 'failed' => 0, 'locked_until' => null]);
                }
                if ($password !== '') {
                    DB::table('staff')->where('id', $cur->id)->update(['password_hash' => $this->hasher->make($password), 'failed' => 0, 'locked_until' => null]);
                }
                $this->audit->record('ubah_staf', $name, $actingId);

                return;
            }
            $name = trim((string) ($x['name'] ?? ''));
            if (mb_strlen($name) < 2) {
                throw new DomainFail('Isi nama staf.', 422, 'validasi');
            }
            if (empty($x['username']) || $password === '') {
                throw new DomainFail('Isi username dan password.', 422, 'validasi');
            }
            $hasPin = $pin !== null && $pin !== '';
            [$role, $roleId] = $this->pickRole($x['role'] ?? null, $x['role_id'] ?? null);
            $isOwner = $role === 'owner';
            if (! $hasPin && ($isOwner || ($x['supervisor'] ?? false))) {
                throw new DomainFail(($isOwner ? 'Pemilik' : 'Supervisor').' perlu PIN 6 angka untuk menyetujui.', 422, 'validasi');
            }
            $this->assertNameFree($name, 0);
            $this->assertUsernameFree($x['username'], 0);
            DB::table('staff')->insert([
                'name' => $name, 'username' => $x['username'], 'role' => $role, 'role_id' => $roleId,
                'phone' => ! empty($x['phone']) ? Phone::normalize($x['phone']) : '', 'supervisor' => $isOwner || (bool) ($x['supervisor'] ?? false),
                // Tanpa PIN: isi acak, jadi tidak ada PIN yang cocok.
                'pin_hash' => $this->hasher->make($hasPin ? $pin : Str::random(40)), 'password_hash' => $this->hasher->make($password), 'created_at' => now(),
            ]);
            $this->audit->record('ubah_staf', $name, $actingId);
        });
    }

    private function assertUsernameFree(?string $username, int $exceptId): void
    {
        if ($username !== null && DB::table('staff')->where('username', $username)->where('id', '!=', $exceptId)->exists()) {
            throw DomainFail::conflict('Username itu sudah dipakai.');
        }
    }

    private function assertNameFree(string $name, int $exceptId): void
    {
        if (DB::table('staff')->where('name', $name)->where('id', '!=', $exceptId)->exists()) {
            throw DomainFail::conflict('Nama staf itu sudah dipakai.');
        }
    }
}
