<?php

declare(strict_types=1);

namespace App\Modules\Admin\Services;

use App\Auth\PinHasher;
use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use App\Support\Phone;
use Illuminate\Support\Facades\DB;

/**
 * Akun staf: daftar, tambah, ubah peran, ganti PIN, nonaktifkan. Mengganti PIN otomatis mengeluarkan sesi lama.
 */
class StaffAdmin
{
    public function __construct(private readonly PinHasher $hasher, private readonly AuditLogger $audit) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(): array
    {
        return DB::table('staff')->orderByDesc('active')->orderBy('id')->get(['id', 'name', 'role', 'phone', 'supervisor', 'active'])
            ->map(fn (object $r): array => (array) $r)->all();
    }

    /**
     * @param  array{id?: int|null, name?: string|null, role?: string|null, pin?: string|null, active?: bool|null, phone?: string|null, supervisor?: bool|null}  $x
     */
    public function save(array $x, int $actingId): void
    {
        $pin = $x['pin'] ?? null;
        if ($pin !== null && $pin !== '' && ! PinHasher::isValid($pin)) {
            throw new DomainFail('PIN harus 6 angka.', 422, 'validasi');
        }
        DB::transaction(function () use ($x, $actingId, $pin): void {
            if (! empty($x['id'])) {
                $cur = DB::table('staff')->where('id', $x['id'])->lockForUpdate()->first() ?? throw DomainFail::notFound('Staf tidak ditemukan.');
                if (($x['active'] ?? true) === false && (int) $cur->id === $actingId) {
                    throw DomainFail::conflict('Akun yang sedang dipakai tidak bisa dinonaktifkan.');
                }
                $name = trim((string) ($x['name'] ?? $cur->name));
                $this->assertNameFree($name, (int) $cur->id);
                $isOwner = $cur->role === 'owner';
                if ($isOwner && ($x['active'] ?? true) === false) {
                    throw DomainFail::conflict('Akun pemilik tidak bisa dinonaktifkan.');
                }
                DB::table('staff')->where('id', $cur->id)->update([
                    'name' => $name, 'role' => $isOwner ? 'owner' : ($x['role'] ?? $cur->role), 'phone' => isset($x['phone']) && $x['phone'] !== '' ? Phone::normalize($x['phone']) : ($x['phone'] ?? $cur->phone),
                    'supervisor' => $isOwner ? true : ($x['supervisor'] ?? (bool) $cur->supervisor), 'active' => ($x['active'] ?? true) !== false,
                ]);
                if ($pin !== null && $pin !== '') {
                    DB::table('staff')->where('id', $cur->id)->update(['pin_hash' => $this->hasher->make($pin), 'failed' => 0, 'locked_until' => null]);
                }
                $this->audit->record('ubah_staf', $name, $actingId);

                return;
            }
            $name = trim((string) ($x['name'] ?? ''));
            if (mb_strlen($name) < 2) {
                throw new DomainFail('Isi nama staf.', 422, 'validasi');
            }
            if ($pin === null || $pin === '') {
                throw new DomainFail('PIN harus 6 angka.', 422, 'validasi');
            }
            $this->assertNameFree($name, 0);
            DB::table('staff')->insert([
                'name' => $name, 'role' => in_array($x['role'] ?? '', ['kasir', 'floor'], true) ? $x['role'] : 'kasir',
                'phone' => ! empty($x['phone']) ? Phone::normalize($x['phone']) : '', 'supervisor' => (bool) ($x['supervisor'] ?? false),
                'pin_hash' => $this->hasher->make($pin), 'created_at' => now(),
            ]);
            $this->audit->record('ubah_staf', $name, $actingId);
        });
    }

    private function assertNameFree(string $name, int $exceptId): void
    {
        if (DB::table('staff')->where('name', $name)->where('id', '!=', $exceptId)->exists()) {
            throw DomainFail::conflict('Nama staf itu sudah dipakai.');
        }
    }
}
