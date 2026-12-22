<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Controllers;

use App\Auth\AuthSessions;
use App\Http\Controllers\Controller;
use App\Models\Member;
use App\Modules\Game\Http\Requests\CodeRequest;
use App\Modules\Game\Http\Requests\GuestRequest;
use App\Modules\Game\Http\Requests\HandRequest;
use App\Modules\Game\Http\Requests\JoinRequest;
use App\Modules\Game\Http\Requests\KickRequest;
use App\Modules\Game\Http\Requests\SetupRequest;
use App\Modules\Game\Services\GameService;
use App\Modules\Game\Services\GameState;
use App\Modules\Game\Services\RuleBook;
use App\Modules\Game\Services\SelfStart;
use App\Modules\Game\Services\Standings;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Layar meja untuk pemain: duduk, catat hand, selesai. Halaman meja boleh dilihat tanpa masuk.
 */
class PlayController extends Controller
{
    public function __construct(
        private readonly GameService $games,
        private readonly GameState $state,
        private readonly Standings $standings,
        private readonly SelfStart $selfStart,
    ) {}

    public function table(Request $request, AuthSessions $sessions, string $code): JsonResponse
    {
        $member = $sessions->current($request, 'member');

        $memberId = $member instanceof Member && ! $member->blocked ? (int) $member->id : null;
        $page = $this->games->tablePage($code, $memberId);

        return ApiResponse::ok($page + ['self_start' => $page['running'] ? null : $this->selfStart->offer((int) $page['table']['id'], $memberId)]);
    }

    public function start(CodeRequest $request): JsonResponse
    {
        return ApiResponse::ok(['seat' => $this->selfStart->start((string) $request->validated('code'), $this->me($request))]);
    }

    public function join(JoinRequest $request): JsonResponse
    {
        $seat = $this->games->join((string) $request->validated('code'), $this->me($request), $request->validated('seat'));

        return ApiResponse::ok(['seat' => $seat]);
    }

    public function guest(GuestRequest $request): JsonResponse
    {
        $this->games->addGuest((string) $request->validated('code'), $this->me($request), (int) $request->validated('seat'), trim((string) $request->validated('name')));

        return ApiResponse::ok(['saved' => true]);
    }

    public function leave(Request $request): JsonResponse
    {
        $this->games->leave($this->me($request));

        return ApiResponse::ok(['left' => true]);
    }

    public function kick(KickRequest $request): JsonResponse
    {
        $this->games->kick((string) $request->validated('code'), $this->me($request), (int) $request->validated('seat'));

        return ApiResponse::ok(['kicked' => true]);
    }

    public function setup(SetupRequest $request): JsonResponse
    {
        $me = $this->me($request);
        [, $game] = $this->games->seatedGame((string) $request->validated('code'), $me);
        $this->games->setup($game->id, $request->validated('ruleset'), $request->validated('first_dealer'), ['member' => $me]);

        return ApiResponse::ok(['saved' => true]);
    }

    public function preview(HandRequest $request): JsonResponse
    {
        [, $game] = $this->games->seatedGame((string) $request->validated('code'), $this->me($request));

        return ApiResponse::ok($this->games->preview($game, $request->safe()->except('code')));
    }

    public function hand(HandRequest $request): JsonResponse
    {
        $me = $this->me($request);
        [, $game] = $this->games->seatedGame((string) $request->validated('code'), $me);
        $id = $this->games->record($game->id, $request->safe()->except('code'), ['member' => $me], true);

        return ApiResponse::ok(['id' => $id, 'game' => $this->state->view($game->id, $me)]);
    }

    public function cancel(Request $request, int $hand): JsonResponse
    {
        $this->games->cancelOwn($hand, $this->me($request));

        return ApiResponse::ok(['canceled' => true]);
    }

    public function end(CodeRequest $request): JsonResponse
    {
        $me = $this->me($request);
        [, $game] = $this->games->seatedGame((string) $request->validated('code'), $me);
        $this->games->end($game->id, ['member' => $me]);

        return ApiResponse::ok(['ended' => true]);
    }

    public function leaderboard(Request $request): JsonResponse
    {
        $data = validator($request->query(), [
            'period' => ['nullable', 'in:malam,minggu,bulan,musim'],
            'key' => ['nullable', 'string', 'max:10'],
            'board' => ['nullable', Rule::in([...array_column(RuleBook::all(), 'key'), Standings::HOURS_BOARD])],
        ])->validate();

        return ApiResponse::ok($this->standings->leaderboard($data['period'] ?? 'minggu', $data['key'] ?? null, $data['board'] ?? null));
    }

    public function rules(SettingsService $settings): JsonResponse
    {
        $all = RuleBook::all();
        $rules = array_values(array_filter($all, fn (array $r): bool => $settings->ruleOn($r['key'])));

        return ApiResponse::ok(['main' => $settings->get('game_ruleset', 'orama108'), 'rules' => $rules, 'all' => $all, 'off' => $settings->rulesOff(), 'venue' => $settings->get('venue_name', '')]);
    }

    public function card(Request $request): JsonResponse
    {
        /** @var Member $member */
        $member = $request->user('member');

        $active = DB::table('game_seats as gs')->join('games as g', 'g.id', '=', 'gs.game_id')->join('venue_tables as t', 't.id', '=', 'g.table_id')
            ->where('gs.member_id', $member->id)->whereNull('gs.left_at')->where('g.status', 'main')->value('t.code');

        return ApiResponse::ok($this->standings->playerCard((object) $member->getAttributes()) + ['active_table' => $active]);
    }

    private function me(Request $request): int
    {
        /** @var Member $member */
        $member = $request->user('member');

        return (int) $member->id;
    }
}
