<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\BusinessDay;
use App\Support\PageInput;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Riwayat hand per member, untuk staf mencari hand yang salah catat.
 */
class HandHistory
{
    public function __construct(private readonly GameState $state, private readonly SettingsService $settings) {}

    /**
     * @param  array{from?: string|null, to?: string|null, table?: int|string|null, member?: int|string|null, status?: string|null}  $f
     * @return array{rows: list<array<string, mixed>>, meta: array<string, mixed>}
     */
    public function page(array $f, PageInput $page): array
    {
        $cut = (int) $this->settings->get('day_cutoff', 0);
        $q = DB::table('hands as h')->join('games as g', 'g.id', '=', 'h.game_id')->leftJoin('venue_tables as t', 't.id', '=', 'g.table_id')
            ->leftJoin('members as m', 'm.id', '=', 'h.recorded_by_member')->leftJoin('staff as st', 'st.id', '=', 'h.recorded_by_staff')
            ->leftJoin('staff as vs', 'vs.id', '=', 'h.voided_by_staff')
            ->when($f['from'] ?? null, fn (Builder $x, string $d) => $x->where('h.occurred_at', '>=', BusinessDay::range($d, $cut)[0]))
            ->when($f['to'] ?? null, fn (Builder $x, string $d) => $x->where('h.occurred_at', '<', BusinessDay::range($d, $cut)[1]))
            ->when($f['table'] ?? null, fn (Builder $x, int|string $id) => $x->where('g.table_id', (int) $id))
            ->when($f['status'] ?? null, fn (Builder $x, string $s) => $x->where('h.status', $s))
            ->when($f['member'] ?? null, fn (Builder $x, int|string $id) => $x->whereExists(fn (Builder $s) => $s->from('hand_scores as hs')->selectRaw('1')
                ->whereColumn('hs.hand_id', 'h.id')->where(fn (Builder $w) => $w->where('hs.member_id', (int) $id)->orWhere('hs.played_by', (int) $id))))
            ->orderByDesc('h.occurred_at')->orderByDesc('h.id');
        // Dihitung sebelum daftarnya dipotong per halaman.
        $memberId = (int) ($f['member'] ?? 0);
        $points = $memberId > 0 ? $this->total($memberId, clone $q) : 0;
        ['rows' => $rows, 'meta' => $meta] = $page->get($q, ['h.*', 'g.ruleset', 'g.status as game_status', 'g.event_id', 't.name as table_name',
            'm.nickname as by_member', 'st.name as by_staff', 'vs.name as voided_by']);
        $names = $this->state->namesInGames($rows->pluck('game_id')->unique()->values()->all());
        $own = $memberId > 0 ? $this->own($memberId, $rows->pluck('id')->all()) : [];
        if ($memberId > 0) {
            $meta['member'] = DB::table('members')->where('id', $memberId)->first(['id', 'nickname', 'name', 'avatar'])
                ?? throw DomainFail::notFound('Member tidak ditemukan.');
            $meta['points'] = $points;
        }

        return ['rows' => $rows->map(fn (object $h): array => $this->state->handRow($h, $names) + [
            'game_id' => (int) $h->game_id, 'game_status' => $h->game_status, 'event_id' => $h->event_id, 'table_name' => $h->table_name,
            'ruleset' => $h->ruleset, 'rule' => RuleBook::get((string) $h->ruleset)['name'], 'voided_by' => $h->voided_by,
        ] + ($memberId > 0 ? ['own' => $own[(int) $h->id] ?? []] : []))->all(), 'meta' => $meta];
    }

    /**
     * Member yang pernah main, yang terakhir main di atas.
     *
     * @return array{rows: list<array<string, mixed>>, meta: array<string, int>}
     */
    public function members(string $search, PageInput $page): array
    {
        // Yang poinnya sudah pindah ke pengganti tetap terdaftar, karena ia yang memainkan hand itu.
        $part = DB::table('hand_scores')->whereNotNull('member_id')->select(['member_id as id', 'hand_id'])
            ->union(DB::table('hand_scores')->whereNotNull('played_by')->select(['played_by as id', 'hand_id']));
        $played = DB::query()->fromSub($part, 'p')->join('hands as h', 'h.id', '=', 'p.hand_id')
            ->groupBy('p.id')->selectRaw('p.id, COUNT(*) AS hands, MAX(h.occurred_at) AS last_at');
        $like = '%'.addcslashes($search, '%_\\').'%';
        $q = DB::table('members as m')->joinSub($played, 'x', 'x.id', '=', 'm.id')
            ->when($search !== '', fn (Builder $b) => $b->where(fn (Builder $w) => $w->where('m.nickname', 'like', $like)
                ->orWhere('m.name', 'like', $like)->orWhere('m.phone', 'like', $like)))
            ->orderByDesc('x.last_at')->orderBy('m.id');
        ['rows' => $rows, 'meta' => $meta] = $page->get($q, ['m.id', 'm.nickname', 'm.name', 'm.avatar', 'x.hands', 'x.last_at']);

        return ['rows' => $rows->map(fn (object $r): array => ['hands' => (int) $r->hands] + (array) $r)->all(), 'meta' => $meta];
    }

    /**
     * Skor member ini di tiap hand, beserta asal atau tujuan poinnya kalau kursinya berpindah orang.
     *
     * @param  list<int>  $handIds
     * @return array<int, list<array{seat: int, points: int, counted: bool, from: string|null, to: string|null}>>
     */
    private function own(int $memberId, array $handIds): array
    {
        $out = [];
        $rows = DB::table('hand_scores as hs')->leftJoin('members as o', 'o.id', '=', 'hs.member_id')->leftJoin('members as p', 'p.id', '=', 'hs.played_by')
            ->whereIn('hs.hand_id', $handIds)->where(fn (Builder $w) => $w->where('hs.member_id', $memberId)->orWhere('hs.played_by', $memberId))
            ->orderBy('hs.seat')->get(['hs.hand_id', 'hs.seat', 'hs.points', 'hs.member_id', 'hs.played_by', 'o.nickname as owner', 'p.nickname as player']);
        foreach ($rows as $r) {
            $mine = (int) $r->member_id === $memberId;
            $moved = $r->member_id !== $r->played_by;
            $out[(int) $r->hand_id][] = ['seat' => (int) $r->seat, 'points' => (int) $r->points, 'counted' => $mine,
                'from' => $mine && $moved ? ($r->player ?? 'tamu') : null, 'to' => $mine ? null : ($r->owner ?? 'tamu')];
        }

        return $out;
    }

    /** Jumlah poin member dari semua hand yang dihitung di saringan yang sama. */
    private function total(int $memberId, Builder $hands): int
    {
        return (int) DB::table('hand_scores')->where('member_id', $memberId)
            ->whereIn('hand_id', $hands->reorder()->where('h.status', 'final')->select('h.id'))->sum('points');
    }
}
