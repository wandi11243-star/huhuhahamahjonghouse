<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Support\Facades\Auth;

/**
 * Catatan jejak tindakan staf (tabel audit_log). Staf diambil dari sesi yang sedang masuk.
 */
class AuditLogger
{
    public function record(string $action, int|string $detail = '', ?int $staffId = null): void
    {
        AuditLog::query()->create([
            'staff_id' => $staffId ?? Auth::guard('staff')->id(),
            'action' => mb_substr($action, 0, 64),
            'detail' => mb_substr((string) $detail, 0, 1000),
            'occurred_at' => now(),
        ]);
    }
}
