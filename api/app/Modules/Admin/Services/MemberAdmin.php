<?php

declare(strict_types=1);

namespace App\Modules\Admin\Services;

use App\Auth\PinHasher;
use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Pengurusan akun member oleh staf: gantungan NFC, reset PIN, blokir.
 */
class MemberAdmin
{
    public function __construct(private readonly PinHasher $hasher, private readonly AuditLogger $audit) {}

    /**
     * Gantungan hilang diganti kode baru, jadi yang lama otomatis tidak berlaku.
     */
    public function assignTag(int $memberId, int $staffId): string
    {
        $this->member($memberId);

        return DB::transaction(function () use ($memberId, $staffId): string {
            DB::table('nfc_tags')->where('member_id', $memberId)->delete();
            $code = Str::upper(Str::random(10));
            DB::table('nfc_tags')->insert(['code' => $code, 'member_id' => $memberId, 'created_at' => now()]);
            $this->audit->record('hubungkan_nfc', $memberId, $staffId);

            return $code;
        });
    }

    public function removeTag(int $memberId, int $staffId): void
    {
        $this->member($memberId);
        DB::table('nfc_tags')->where('member_id', $memberId)->delete();
        $this->audit->record('lepas_nfc', $memberId, $staffId);
    }

    /**
     * PIN baru mengeluarkan sesi lama (sidik jari sesi memakai hash PIN) dan membuka kunci.
     */
    public function resetPin(int $memberId, string $pin, int $staffId): void
    {
        $this->member($memberId);
        if (! PinHasher::isValid($pin)) {
            throw new DomainFail('PIN harus 6 angka.', 422, 'validasi');
        }
        DB::table('members')->where('id', $memberId)->update(['pin_hash' => $this->hasher->make($pin), 'failed' => 0, 'locked_until' => null]);
        $this->audit->record('reset_pin_member', $memberId, $staffId);
    }

    public function block(int $memberId, bool $blocked, string $reason, int $staffId): void
    {
        $this->member($memberId);
        DB::table('members')->where('id', $memberId)->update(['blocked' => $blocked]);
        $this->audit->record($blocked ? 'blokir_member' : 'buka_blokir_member', "{$memberId}: {$reason}", $staffId);
    }

    private function member(int $id): void
    {
        if (! DB::table('members')->where('id', $id)->exists()) {
            throw DomainFail::notFound('Member tidak ditemukan.');
        }
    }
}
