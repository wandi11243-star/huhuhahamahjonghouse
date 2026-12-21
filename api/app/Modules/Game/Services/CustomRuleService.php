<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Game\Mahjong\Scoring;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Menyimpan aturan main buatan pemilik. Bentuk yang disimpan sama dengan aturan bawaan di Scoring::RULESETS,
 * sehingga hitungan skor tidak perlu tahu aturan itu buatan siapa.
 */
class CustomRuleService
{
    public function __construct(
        private readonly SettingsService $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array<string, mixed>  $x
     */
    public function save(array $x, int $staffId): string
    {
        $combos = (string) $x['combos'];
        $pay = (string) $x['pay'];
        if ($combos === 'none' && $pay !== 'chicken') {
            throw new DomainFail('Tanpa kombinasi berarti poin tetap. Pilih cara bayar Chicken Hand.', 422, 'validasi');
        }
        $catalog = $combos === 'hk' ? Scoring::HK_COMBOS : ($combos === 'orama' ? Scoring::COMBOS : []);

        $patterns = $catalog === [] ? [] : ($x['patterns'] ?? []);
        foreach ($patterns as $pattern) {
            $counts = array_count_values(array_map('strval', $pattern['tiles']));
            if ($counts === []) {
                throw new DomainFail('Pilih ubin untuk hand tambahan.', 422, 'validasi');
            }
            if (max($counts) > 4) {
                throw new DomainFail('Satu jenis ubin maksimal 4 buah.', 422, 'validasi');
            }
            if ($pattern['honorPair'] && (max($counts) > 1 || array_diff($pattern['tiles'], ['we', 'ws', 'ww', 'wn', 'dr', 'dg', 'dw']) !== [])) {
                throw new DomainFail('Pilih jenis angin atau naga untuk pasangan honor.', 422, 'validasi');
            }
        }
        $values = [];
        foreach ((array) ($x['values'] ?? []) as $id => $val) {
            $id = (int) $id;
            if (! isset($catalog[$id])) {
                continue;
            }
            $v = (int) $val['v'];
            $vj = isset($val['vj'], $catalog[$id]['vj']) ? (int) $val['vj'] : null;
            if ($v !== $catalog[$id]['v'] || ($vj !== null && $vj !== $catalog[$id]['vj'])) {
                $values[$id] = $vj !== null ? ['v' => $v, 'vj' => $vj] : ['v' => $v];
            }
        }
        $off = array_values(array_unique(array_filter(array_map('intval', (array) ($x['off'] ?? [])), fn (int $id): bool => isset($catalog[$id]))));
        sort($off);

        $mult = [];
        foreach (array_keys(Scoring::PAY_DEFAULTS[$pay]) as $k) {
            $mult[$k] = (int) ($x['mult'][$k] ?? Scoring::PAY_DEFAULTS[$pay][$k]);
        }
        $kongOpen = (int) $x['kong_open'];
        $kongClosed = (int) $x['kong_closed'];

        $def = [
            'combos' => $combos, 'pay' => $pay, 'mult' => $mult,
            'minFaan' => $combos === 'none' ? 0 : (int) $x['min_faan'], 'maxFaan' => (int) $x['max_faan'], 'hands' => (int) $x['hands'],
            'kong' => $kongOpen > 0 || $kongClosed > 0 ? ['terbuka' => $kongOpen, 'tertutup' => $kongClosed] : null,
            'penalty' => (int) $x['penalty'], 'dealerStays' => (string) $x['dealer_stays'],
            'values' => $values, 'off' => $off, 'patterns' => $patterns,
            'table' => $pay === 'hk' ? (string) ($x['table'] ?? 'half') : 'half',
            'points' => null,
            'start' => $pay === 'saldo' ? (int) ($x['start'] ?? 0) : 0,
        ];
        if ($def['table'] === 'custom') {
            $points = array_values(array_map('intval', (array) ($x['points'] ?? [])));
            if (count($points) !== 14) {
                throw new DomainFail('Isi poin untuk 0 sampai 13 faan.', 422, 'validasi');
            }
            $def['points'] = $points;
        } else {
            unset($def['points']);
        }
        if ($def['maxFaan'] > 0 && $def['maxFaan'] < $def['minFaan']) {
            throw new DomainFail('Batas maksimal harus lebih besar dari minimal.', 422, 'validasi');
        }
        $name = trim((string) $x['name']);
        $id = isset($x['id']) ? (int) $x['id'] : null;
        $taken = DB::table('custom_rules')->where('archived', false)->where('name', $name)->when($id !== null, fn ($q) => $q->where('id', '!=', $id))->exists();
        if ($taken || in_array(mb_strtolower($name), array_map(fn (array $r): string => mb_strtolower((string) $r['name']), array_filter(RuleBook::all(), fn (array $r): bool => ! $r['custom'])), true)) {
            throw new DomainFail('Nama aturan ini sudah dipakai.', 422, 'validasi');
        }

        $row = ['name' => $name, 'def' => json_encode($def, JSON_THROW_ON_ERROR), 'updated_at' => now()];
        if ($id !== null) {
            if (! DB::table('custom_rules')->where('id', $id)->where('archived', false)->exists()) {
                throw DomainFail::notFound('Aturan tidak ditemukan.');
            }
            DB::table('custom_rules')->where('id', $id)->update($row);
        } else {
            $id = (int) DB::table('custom_rules')->insertGetId($row + ['created_at' => now()]);
        }
        RuleBook::forget();
        $this->audit->record('ubah_pengaturan', "aturan main buatan c{$id}: {$name}", $staffId);

        return 'c'.$id;
    }

    /**
     * Menghapus dari pilihan. Game lama tetap memakai aturan ini untuk tampilannya.
     */
    public function archive(int $id, int $staffId): void
    {
        $key = 'c'.$id;
        if ((string) $this->settings->get('game_ruleset', 'orama108') === $key) {
            throw DomainFail::conflict('Aturan ini sedang jadi aturan utama. Ganti aturan utama dulu.');
        }
        if (DB::table('games')->where('ruleset', $key)->where('status', 'main')->exists()) {
            throw DomainFail::conflict('Masih ada game yang berjalan dengan aturan ini.');
        }
        if (DB::table('events')->where('ruleset', $key)->whereIn('status', ['draf', 'daftar', 'main'])->exists()) {
            throw DomainFail::conflict('Masih ada acara yang memakai aturan ini.');
        }
        $name = DB::table('custom_rules')->where('id', $id)->value('name') ?? throw DomainFail::notFound('Aturan tidak ditemukan.');
        DB::table('custom_rules')->where('id', $id)->update(['archived' => true, 'updated_at' => now()]);
        $off = array_values(array_diff($this->settings->rulesOff(), [$key]));
        $this->settings->set('rules_off', implode(',', $off));
        RuleBook::forget();
        $this->audit->record('ubah_pengaturan', "hapus aturan main buatan {$key}: {$name}", $staffId);
    }
}
