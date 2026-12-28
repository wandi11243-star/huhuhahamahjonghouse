<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Exceptions\DomainFail;
use App\Modules\Game\Services\Standings;
use App\Modules\Venue\Services\SettingsService;
use App\Support\Season;
use Illuminate\Support\Facades\DB;

/**
 * Halaman publik tanpa masuk: profil tempat, layar TV, kartu pemain. Tidak ada nomor HP atau uang.
 */
class PublicBoard
{
    public function __construct(private readonly SettingsService $settings, private readonly Standings $standings) {}

    /**
     * @return array<string, mixed>
     */
    public function venue(): array
    {
        $s = $this->settings;

        return ['name' => $s->get('venue_name', ''), 'tagline' => $s->get('venue_tagline', ''), 'address' => $s->get('venue_address', ''),
            'logo' => $s->get('venue_logo', ''), 'whatsapp' => $s->get('venue_whatsapp', ''), 'rule' => $s->get('game_ruleset', 'orama108'),
            'tile_photo' => $s->visionKey() !== null];
    }

    /**
     * Beranda tamu: jumlah meja kosong sekarang dan aturan yang dipakai. Hanya angka, tanpa nama atau tagihan.
     *
     * @return array{tables: int, free: int, rule: string}
     */
    public function home(): array
    {
        $tables = DB::table('venue_tables as t')->where('t.active', true);
        $busy = (clone $tables)->whereExists(fn ($q) => $q->selectRaw('1')->from('table_sessions as ts')->whereColumn('ts.table_id', 't.id')->whereNull('ts.ended_at'))->count();
        $total = $tables->count();

        return ['tables' => $total, 'free' => $total - $busy, 'rule' => (string) $this->settings->get('game_ruleset', 'orama108')];
    }

    /**
     * @return array<string, mixed>
     */
    public function tv(): array
    {
        $live = DB::table('games as g')->join('venue_tables as t', 't.id', '=', 'g.table_id')->where('g.status', 'main')->orderBy('t.sort')->orderBy('t.id')
            ->selectRaw("t.name, g.started_at, g.id AS game_id,
                (SELECT COUNT(*) FROM game_seats x WHERE x.game_id = g.id AND x.left_at IS NULL) AS players,
                (SELECT COUNT(*) FROM hands h WHERE h.game_id = g.id AND h.status != 'batal' AND h.kind IN ('menang','seri')) AS hands")->get();
        $champion = DB::table('season_awards as a')->join('members as m', 'm.id', '=', 'a.member_id')->where('a.place', 1)->orderByDesc('a.season')->first(['a.season', 'a.prize', 'm.nickname']);
        $next = DB::table('events')->whereIn('status', ['daftar', 'main'])->where('starts_at', '>=', now()->subHours(6))->orderBy('starts_at')->first(['id', 'name', 'starts_at', 'kind']);

        $boards = $this->standings->boards();

        return $boards + [
            'slides' => $this->slides($boards), 'theme' => $this->settings->tvTheme(), 'slide_seconds' => (int) $this->settings->get('tv_seconds', 15),
            'venue' => $this->settings->get('venue_name', ''), 'tagline' => $this->settings->get('venue_tagline', ''), 'now' => now()->toIso8601String(),
            'season_key' => Season::key(now()), 'live' => $live->all(), 'live_info' => $this->standings->liveInfo(), 'champion' => $champion, 'next_event' => $next,
            'tables' => DB::table('venue_tables')->where('active', true)->count(),
        ];
    }

    /**
     * Papan yang bergantian di layar TV. Aturan utama bulan ini dan peringkat hari ini (setelah papan bulanan) selalu tampil, papan lain hanya bila ada isinya.
     *
     * @param  array<string, list<array<string, mixed>>>  $boards
     * @return list<array{key: string, label: string, title: string, unit: string, rows: list<array<string, mixed>>}>
     */
    private function slides(array $boards): array
    {
        $main = $this->standings->leaderboard('bulan', null);
        $slides = [];
        $today = ['key' => 'hari', 'label' => 'Hari ini', 'title' => 'Skor hari ini', 'unit' => 'skor', 'rows' => $boards['malam']];
        foreach ($main['boards'] as $i => $b) {
            $rows = $i === 0 ? $main['rows'] : $this->standings->leaderboard('bulan', null, $b['key'])['rows'];
            $hours = $b['key'] === Standings::HOURS_BOARD;
            $slides[] = ['key' => "bulan-{$b['key']}", 'label' => 'Bulan ini', 'title' => $b['label'], 'unit' => $hours ? 'menit' : 'skor',
                'rows' => array_map(fn (array $r): array => $hours ? $r + ['points' => $r['minutes']] : $r, array_slice($rows, 0, 10))];
        }
        $slides[] = ['key' => 'musim', 'label' => 'Musim ini', 'title' => 'Juara musim', 'unit' => 'skor', 'rows' => $boards['musim']];
        $slides[] = ['key' => 'hand', 'label' => 'Musim ini', 'title' => 'Hand terbesar', 'unit' => 'poin', 'rows' => $boards['best_hand']];

        $slides = array_values(array_filter($slides, fn (array $s, int $i): bool => $i === 0 || $s['rows'] !== [], ARRAY_FILTER_USE_BOTH));
        $months = count(array_filter($slides, fn (array $s): bool => str_starts_with($s['key'], 'bulan-')));
        array_splice($slides, $months, 0, [$today]);

        return $slides;
    }

    /**
     * @return array<string, mixed>
     */
    public function player(string $nickname, int $page = 1): array
    {
        $m = DB::table('members')->where('nickname', $nickname)->where('blocked', false)->first(['id', 'nickname', 'avatar', 'created_at'])
            ?? throw DomainFail::notFound('Pemain tidak ditemukan.');

        return $this->standings->playerCard($m, $page);
    }

    /**
     * @return array<string, mixed>
     */
    public function tag(string $code): array
    {
        $m = DB::table('nfc_tags as t')->join('members as m', 'm.id', '=', 't.member_id')->where('t.code', $code)->where('m.blocked', false)
            ->first(['m.id', 'm.nickname', 'm.avatar', 'm.created_at']);
        if ($m === null) {
            return ['linked' => false];
        }

        return ['linked' => true, 'member_id' => $m->id] + $this->standings->playerCard($m);
    }
}
