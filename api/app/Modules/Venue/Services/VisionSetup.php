<?php

declare(strict_types=1);

namespace App\Modules\Venue\Services;

use App\Exceptions\DomainFail;
use App\Support\AuditLogger;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Pasang, ganti, dan lepas key NusaRouter untuk baca ubin dari foto. Key dicek dulu sebelum disimpan.
 */
class VisionSetup
{
    public function __construct(private readonly SettingsService $settings, private readonly AuditLogger $audit) {}

    /**
     * @return array{on: bool, balance: float|null, limited: bool|null}
     */
    public function status(): array
    {
        $key = $this->settings->visionKey();

        return $key === null ? ['on' => false, 'balance' => null, 'limited' => null] : $this->describe($this->verify($key));
    }

    /**
     * @return array{on: bool, balance: float|null, limited: bool|null}
     */
    public function save(string $key): array
    {
        if ($key === '') {
            $this->settings->setVisionKey('');
            $this->audit->record('ubah_pengaturan', 'baca foto dimatikan');

            return $this->status();
        }
        $res = $this->verify($key);
        if ($res === null || $res->serverError()) {
            throw new DomainFail('NusaRouter tidak bisa dihubungi. Coba lagi sebentar.', 503, 'layanan');
        }
        if ($res->failed() || $res->json('status') !== 'valid') {
            throw new DomainFail('Key ini tidak dikenal NusaRouter. Salin lagi dari menu API Keys.', 422, 'validasi');
        }
        $this->settings->setVisionKey($key);
        $this->audit->record('ubah_pengaturan', 'key baca foto');

        return $this->describe($res);
    }

    private function verify(string $key): ?Response
    {
        try {
            return Http::withToken($key)->connectTimeout(5)->timeout(10)->get(config('services.nusarouter.url').'/keys/verify');
        } catch (ConnectionException) {
            return null;
        }
    }

    /**
     * @return array{on: bool, balance: float|null, limited: bool|null}
     */
    private function describe(?Response $res): array
    {
        $balance = $res?->json('account.balance_usd');

        return [
            'on' => true,
            'balance' => is_numeric($balance) ? round((float) $balance, 2) : null,
            'limited' => $res !== null && $res->successful() ? $res->json('key.spend_limit') !== null : null,
        ];
    }
}
