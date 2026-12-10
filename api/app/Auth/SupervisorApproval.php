<?php

declare(strict_types=1);

namespace App\Auth;

use App\Enums\StaffRole;
use App\Exceptions\DomainFail;
use App\Models\Staff;

/**
 * Tindakan sensitif (diskon besar, batal tagihan lunas, dst): pemilik atau supervisor boleh langsung,
 * kasir biasa perlu supervisor yang memasukkan PIN-nya.
 */
class SupervisorApproval
{
    public function __construct(private readonly PinGate $pinGate) {}

    /**
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     * @return int id staf yang menyetujui
     *
     * @throws DomainFail
     */
    public function require(Staff $actor, ?array $approval, string $what): int
    {
        if ($actor->role === StaffRole::Owner->value || $actor->supervisor) {
            return (int) $actor->getKey();
        }

        $approverId = (int) ($approval['staff_id'] ?? 0);
        if ($approverId === 0) {
            throw DomainFail::forbidden("{$what} perlu persetujuan supervisor. Minta supervisor memasukkan PIN.");
        }

        $approver = Staff::query()->where('active', true)->find($approverId);
        if ($approver === null || ! ($approver->role === StaffRole::Owner->value || $approver->supervisor)) {
            throw DomainFail::forbidden('Yang menyetujui harus pemilik atau supervisor.');
        }

        $this->pinGate->verify($approver, is_scalar($approval['pin'] ?? null) ? (string) $approval['pin'] : null, "PIN {$approver->name} salah.");

        return (int) $approver->getKey();
    }
}
