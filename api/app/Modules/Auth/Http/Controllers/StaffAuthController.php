<?php

declare(strict_types=1);

namespace App\Modules\Auth\Http\Controllers;

use App\Auth\AuthSessions;
use App\Auth\PinGate;
use App\Auth\PinHasher;
use App\Enums\StaffRole;
use App\Exceptions\DomainFail;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Auth\Http\Requests\StaffLoginRequest;
use App\Modules\Auth\Http\Requests\StaffSetupRequest;
use App\Modules\Auth\Http\Resources\StaffResource;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class StaffAuthController extends Controller
{
    public function __construct(
        private readonly AuthSessions $sessions,
        private readonly PinGate $pinGate,
        private readonly PinHasher $hasher,
        private readonly SettingsService $settings,
    ) {}

    /**
     * Status awal untuk layar masuk: perlu setup pemilik atau tidak, dan siapa yang sudah masuk. Daftar staf tidak dibuka ke umum.
     */
    public function status(Request $request): JsonResponse
    {
        $hasStaff = Staff::query()->exists();
        $me = $this->sessions->current($request, 'staff');

        return ApiResponse::ok([
            'needs_setup' => ! $hasStaff,
            'setup_key_required' => ! $hasStaff && $this->setupKey() !== '',
            'me' => $me instanceof Staff && $me->active ? StaffResource::make($me)->resolve() : null,
            'today' => $this->settings->today(),
            'venue' => $this->settings->get('venue_name'),
            'cutoff' => $this->settings->get('day_cutoff'),
            'tabs' => $this->settings->get('pos_tabs'),
            'features_off' => $this->settings->get('features_off'),
        ]);
    }

    /**
     * Membuat pemilik pertama. Hanya bisa sekali. Bila OWNER_SETUP_KEY diisi di server, kunci itu wajib dikirim,
     * supaya orang yang kebetulan membuka alamat ini lebih dulu tidak otomatis menjadi pemilik.
     */
    public function setup(StaffSetupRequest $request): JsonResponse
    {
        $key = $this->setupKey();
        if ($key !== '' && ! hash_equals($key, (string) $request->validated('setup_key', ''))) {
            throw DomainFail::forbidden('Kunci setup salah.');
        }

        $owner = Cache::lock('staff-setup', 10)->block(5, function () use ($request): Staff {
            if (Staff::query()->exists()) {
                throw DomainFail::conflict('Pemilik sudah dibuat.');
            }

            return Staff::query()->create([
                'name' => trim((string) $request->validated('name')),
                'username' => (string) $request->validated('username'),
                'role' => StaffRole::Owner->value,
                'phone' => (string) $request->validated('phone', ''),
                'supervisor' => true,
                'pin_hash' => $this->hasher->make((string) $request->validated('pin')),
                'password_hash' => $this->hasher->make((string) $request->validated('password')),
                'created_at' => now(),
            ]);
        });

        $this->sessions->login($request, 'staff', $owner);
        app(AuditLogger::class)->record('setup_pemilik', $owner->name, $owner->id);

        return ApiResponse::ok(StaffResource::make($owner)->resolve(), status: 201);
    }

    public function login(StaffLoginRequest $request): JsonResponse
    {
        $staff = Staff::query()->where('active', true)->where('username', $request->validated('username'))->first();
        $password = (string) $request->validated('password');
        // Pesan sama untuk username yang tidak ada dan password yang salah, supaya username tidak bisa ditebak.
        $wrong = 'Username atau password salah.';

        if ($staff === null) {
            $this->hasher->burn($password);
            throw new DomainFail($wrong, 401, 'pin_salah');
        }

        $this->pinGate->verifyPassword($staff, $password, $wrong);
        $this->sessions->login($request, 'staff', $staff);

        return ApiResponse::ok(StaffResource::make($staff)->resolve());
    }

    public function logout(Request $request): JsonResponse
    {
        $this->sessions->logout($request, 'staff');

        return ApiResponse::ok(['ok' => true]);
    }

    private function setupKey(): string
    {
        return (string) config('huhuhaha.owner_setup_key', '');
    }
}
