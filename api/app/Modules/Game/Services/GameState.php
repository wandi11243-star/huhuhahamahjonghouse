<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Modules\Venue\Services\SettingsService;
use Illuminate\Support\Facades\DB;

/**
 * Keadaan satu game: posisi (dealer, angin ronde), kursi, daftar hand, dan total skor.
 */
class GameState
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * Posisi game berikutnya. Hand yang dihitung maju: menang, seri, dan skor bebas (kong dan penalti tidak memutar dealer).
     *
     * @param  iterable<object>  $hands
     * @return array{index: int, number: int, per: int, babak: int, in_babak: int, round_wind: int, dealer: int}
     */
    public function position(object $game, iterable $hands): array
    {
        $per = (int) RuleBook::get((string) $game->ruleset)['hands'];
        $k = 0;
        foreach ($hands as $h) {
            if ($h->status !== 'batal' && in_array($h->kind, ['menang', 'seri', 'manual'], true)) {
                $k++;
            }
        }
        $babak = $per > 0 ? intdiv($k, $per) : 0;

        return [
            'index' => $k, 'number' => $k + 1, 'per' => $per, 'babak' => $babak, 'in_babak' => $per > 0 ? ($k % $per) + 1 : $k + 1,
            'round_wind' => $babak % 4, 'dealer' => ((int) $game->first_dealer + $k) % 4,
        ];
    }

    /**
     * Kursi yang sedang terisi.
     *
     * @return list<object>
     */
    public function liveSeats(int $gameId): array
    {
        return DB::table('game_seats as gs')->leftJoin('members as m', 'm.id', '=', 'gs.member_id')
            ->where('gs.game_id', $gameId)->whereNull('gs.left_at')->orderBy('gs.seat')
            ->get(['gs.seat', 'gs.member_id', 'gs.guest_name', 'gs.joined_at', 'm.nickname', 'm.avatar'])->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function view(int $gameId, ?int $viewerMember = null, bool $staff = false): array
    {
        $game = DB::table('games')->where('id', $gameId)->first();
        abort_if($game === null, 404);

        $seats = $game->status === 'main'
            ? $this->liveSeats($gameId)
            : DB::table('game_seats as gs')->leftJoin('members as m', 'm.id', '=', 'gs.member_id')
                ->whereIn('gs.id', DB::table('game_seats')->where('game_id', $gameId)->groupBy('seat')->selectRaw('MAX(id)'))
                ->orderBy('gs.seat')->get(['gs.seat', 'gs.member_id', 'gs.guest_name', 'gs.joined_at', 'm.nickname', 'm.avatar'])->all();
        $hands = DB::table('hands as h')->leftJoin('members as m', 'm.id', '=', 'h.recorded_by_member')->leftJoin('staff as st', 'st.id', '=', 'h.recorded_by_staff')
            ->where('h.game_id', $gameId)->orderBy('h.id')->get(['h.*', 'm.nickname as by_member', 'st.name as by_staff'])->all();
        $log = $staff
            ? DB::table('game_log as l')->leftJoin('members as m', 'm.id', '=', 'l.member_id')->leftJoin('staff as st', 'st.id', '=', 'l.staff_id')
                ->where('l.game_id', $gameId)->orderBy('l.id')->get(['l.*', 'm.nickname', 'st.name as staff_name'])->all()
            : [];

        $pos = $this->position($game, $hands);
        $totals = [0, 0, 0, 0];
        foreach ($hands as $h) {
            if ($h->status !== 'batal') {
                foreach ((array) json_decode((string) $h->scores, true) as $i => $v) {
                    $totals[$i] += (int) $v;
                }
            }
        }
        $rule = RuleBook::get((string) $game->ruleset);
        $bySeat = [];
        foreach ($seats as $s) {
            $bySeat[$s->seat] = $s;
        }
        $name = fn (?int $i): string => $i === null ? '' : ($bySeat[$i]->nickname ?? $bySeat[$i]->guest_name ?? 'Kursi '.($i + 1));
        $table = $game->table_id !== null ? DB::table('venue_tables')->where('id', $game->table_id)->first(['name', 'code']) : null;

        return [
            'id' => $game->id, 'status' => $game->status, 'ruleset' => $game->ruleset,
            'rule' => ['key' => $rule['key'], 'name' => $rule['name'], 'short' => $rule['short'], 'min' => $rule['minFaan'], 'faan' => $rule['faan'], 'manual' => $rule['manual']],
            'table' => $table, 'event_id' => $game->event_id, 'event_round' => $game->event_round,
            'started_at' => $game->started_at, 'ended_at' => $game->ended_at, 'first_dealer' => (int) $game->first_dealer,
            'position' => $pos + ['wind_name' => RuleBook::WIND_NAMES[$pos['round_wind']]],
            'seats' => array_map(fn (int $i): array => [
                'seat' => $i, 'empty' => ! isset($bySeat[$i]), 'member_id' => $bySeat[$i]->member_id ?? null, 'nickname' => $bySeat[$i]->nickname ?? null,
                'guest' => $bySeat[$i]->guest_name ?? null, 'avatar' => $bySeat[$i]->avatar ?? null, 'name' => $name($i),
                'wind' => ($i - $pos['dealer'] + 4) % 4, 'dealer' => $i === $pos['dealer'], 'total' => $totals[$i],
                'you' => $viewerMember !== null && ($bySeat[$i]->member_id ?? null) === $viewerMember,
            ], [0, 1, 2, 3]),
            'hands' => array_reverse(array_map(function (object $h) use ($name, $viewerMember): array {
                $d = (array) json_decode((string) $h->detail, true);

                return [
                    'id' => $h->id, 'number' => $h->number, 'kind' => $h->kind, 'status' => $h->status, 'faan' => $h->faan, 'winner' => $h->winner, 'from' => $h->from_seat,
                    'dealer' => $h->dealer, 'round_wind' => $h->round_wind, 'scores' => json_decode((string) $h->scores, true), 'occurred_at' => $h->occurred_at,
                    'edited_at' => $h->edited_at, 'lines' => $d['lines'] ?? [], 'tiles' => $d['tiles'] ?? null, 'kong' => $d['kong'] ?? null, 'note' => $d['note'] ?? '',
                    'title' => $this->title($h, $name, $d), 'by' => $h->by_member ?? $h->by_staff ?? '',
                    'mine' => $viewerMember !== null && (int) $h->recorded_by_member === $viewerMember,
                ];
            }, $hands)),
            'log' => $log, 'big_hand' => (int) $this->settings->get('big_hand_faan', 30),
        ];
    }

    /**
     * @param  array<string, mixed>  $d
     */
    private function title(object $h, callable $name, array $d): string
    {
        return match ($h->kind) {
            'seri' => 'Seri, tidak ada yang menang',
            'kong' => $name($h->winner).' kong '.(($d['kong'] ?? '') === 'tertutup' ? 'tertutup' : 'terbuka'),
            'penalti' => 'Penalti '.$name($h->winner).(($d['note'] ?? '') !== '' ? ": {$d['note']}" : ''),
            'manual' => 'Skor ronde',
            default => $h->from_seat === null ? $name($h->winner).' tarik sendiri' : $name($h->winner).' makan buangan '.$name($h->from_seat),
        };
    }
}
