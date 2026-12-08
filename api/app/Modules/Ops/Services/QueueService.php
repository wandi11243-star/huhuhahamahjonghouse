<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\Phone;
use Illuminate\Support\Facades\DB;

/**
 * Antrean tamu yang datang langsung.
 */
class QueueService
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * @return array<string, mixed>
     */
    public function board(): array
    {
        $rows = DB::table('queue_entries as q')->leftJoin('table_types as ty', 'ty.id', '=', 'q.type_id')->leftJoin('venue_tables as t', 't.id', '=', 'q.table_id')
            ->where('q.business_day', $this->settings->today())->orderBy('q.created_at')->orderBy('q.id')->get(['q.*', 'ty.name as type_name', 't.name as table_name'])->all();
        $free = DB::table('venue_tables as t')->where('t.active', true)
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('table_sessions as ts')->whereColumn('ts.table_id', 't.id')->whereNull('ts.ended_at'))->count();
        $ends = DB::table('table_sessions')->whereNull('ended_at')->get(['mode', 'started_at', 'planned_min'])
            ->map(fn (object $r): int => strtotime((string) $r->started_at.' UTC') + ($r->mode === 'terbuka' ? 180 : (int) $r->planned_min) * 60)->sort()->values();

        return ['rows' => $rows, 'free' => $free, 'next_free' => $free > 0 ? now()->timestamp : ($ends[0] ?? null), 'ends' => $ends->take(6)->all()];
    }

    /**
     * @param  array{name: string, phone?: string|null, pax?: int|null, type_id?: int|null, note?: string|null}  $x
     */
    public function add(array $x): void
    {
        DB::table('queue_entries')->insert([
            'name' => trim($x['name']), 'phone' => ! empty($x['phone']) ? Phone::normalize($x['phone']) : '', 'pax' => max(1, (int) ($x['pax'] ?? 4)),
            'type_id' => $x['type_id'] ?? null, 'note' => (string) ($x['note'] ?? ''), 'business_day' => $this->settings->today(), 'created_at' => now(),
        ]);
    }

    public function setStatus(int $id, string $status, ?int $tableId): void
    {
        if (! DB::table('queue_entries')->where('id', $id)->exists()) {
            throw DomainFail::notFound('Antrean tidak ditemukan.');
        }
        $set = ['status' => $status];
        if ($tableId !== null) {
            $set['table_id'] = $tableId;
        }
        if ($status === 'dipanggil') {
            $set['called_at'] = now();
        } elseif ($status === 'duduk' || $status === 'batal') {
            $set['done_at'] = now();
        }
        DB::table('queue_entries')->where('id', $id)->update($set);
    }

    /**
     * Layar antrean publik: hanya nama depan.
     *
     * @return array<string, mixed>
     */
    public function publicBoard(): array
    {
        if (! $this->settings->get('queue_public', 0)) {
            throw DomainFail::notFound('Layar antrian tidak aktif.');
        }
        $rows = DB::table('queue_entries')->where('business_day', $this->settings->today())->whereIn('status', ['menunggu', 'dipanggil'])->orderBy('created_at')->orderBy('id')->get(['name', 'pax', 'status']);

        return ['venue' => $this->settings->get('venue_name', ''), 'rows' => $rows->values()->map(fn (object $r, int $i): array => [
            'no' => $i + 1, 'name' => explode(' ', (string) $r->name)[0], 'pax' => $r->pax, 'status' => $r->status,
        ])->all()];
    }
}
