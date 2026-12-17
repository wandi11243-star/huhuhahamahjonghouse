<?php

declare(strict_types=1);

namespace App\Modules\Admin\Services;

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
        return DB::table('staff')->orderByDesc('active')->orderBy('id')->get(['id', 'name', 'username', 'role', 'phone', 'supervisor', 'active', DB::raw('password_hash IS NOT NULL AS has_password')])
            ->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * @param  array{id?: int|null, name?: string|null, username?: string|null, password?: string|null, role?: string|null, pin?: string|null, active?: bool|null, phone?: string|null, supervisor?: bool|null}  $x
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
                $role = $x['role'] ?? $cur->role;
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
                    'name' => $name, 'username' => $username, 'role' => $role, 'phone' => isset($x['phone']) && $x['phone'] !== '' ? Phone::normalize($x['phone']) : ($x['phone'] ?? $cur->phone),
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
            $role = in_array($x['role'] ?? '', ['owner', 'kasir', 'floor'], true) ? $x['role'] : 'kasir';
            $isOwner = $role === 'owner';
            if (! $hasPin && ($isOwner || ($x['supervisor'] ?? false))) {
                throw new DomainFail(($isOwner ? 'Pemilik' : 'Supervisor').' perlu PIN 6 angka untuk menyetujui.', 422, 'validasi');
            }
            $this->assertNameFree($name, 0);
            $this->assertUsernameFree($x['username'], 0);
            DB::table('staff')->insert([
                'name' => $name, 'username' => $x['username'], 'role' => $role,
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
