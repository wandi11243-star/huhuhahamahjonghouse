<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Game\Http\Requests\CustomRuleRequest;
use App\Modules\Game\Http\Requests\ExclusionRequest;
use App\Modules\Game\Http\Requests\HandHistoryRequest;
use App\Modules\Game\Http\Requests\HandRequest;
use App\Modules\Game\Http\Requests\PatternDecisionRequest;
use App\Modules\Game\Http\Requests\SetupRequest;
use App\Modules\Game\Http\Requests\StaffSeatRequest;
use App\Modules\Game\Http\Requests\VoidHandRequest;
use App\Modules\Game\Services\CustomRuleService;
use App\Modules\Game\Services\GameService;
use App\Modules\Game\Services\GameState;
use App\Modules\Game\Services\HandHistory;
use App\Modules\Game\Services\Standings;
use App\Support\ApiResponse;
use App\Support\PageInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Pengelolaan game oleh staf: koreksi hand, persetujuan hand besar, cek pola, juara musim.
 */
class GameController extends Controller
{
    public function __construct(
        private readonly GameService $games,
        private readonly GameState $state,
        private readonly Standings $standings,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $q = validator($request->query(), [
            'day' => ['nullable', 'date_format:Y-m-d'], 'table' => ['nullable', 'integer'], 'status' => ['nullable', 'in:main,selesai,batal'],
        ])->validate();

        ['rows' => $rows, 'meta' => $meta] = $this->games->list($q['day'] ?? null, isset($q['table']) ? (int) $q['table'] : null, $q['status'] ?? null, PageInput::from($request));

        return ApiResponse::ok($rows, $meta);
    }

    public function hands(HandHistoryRequest $request, HandHistory $history): JsonResponse
    {
        ['rows' => $rows, 'meta' => $meta] = $history->page($request->validated(), PageInput::from($request));

        return ApiResponse::ok($rows, $meta);
    }

    public function handMembers(Request $request, HandHistory $history): JsonResponse
    {
        $q = $request->validate(['q' => ['nullable', 'string', 'max:60']], ['q.*' => 'Kata pencarian terlalu panjang.'])['q'] ?? '';
        ['rows' => $rows, 'meta' => $meta] = $history->members(trim((string) $q), PageInput::from($request));

        return ApiResponse::ok($rows, $meta);
    }

    public function show(int $game): JsonResponse
    {
        $this->games->game($game);

        return ApiResponse::ok($this->state->view($game, null, true));
    }

    public function open(Request $request, int $table): JsonResponse
    {
        return ApiResponse::ok($this->games->openForTable($table, $this->staffId($request)));
    }

    public function seat(StaffSeatRequest $request, int $game): JsonResponse
    {
        $v = $request->validated();

        return ApiResponse::ok($this->games->staffSeat($game, (int) $v['seat'], isset($v['member_id']) ? (int) $v['member_id'] : null, $v['guest_name'] ?? null, $this->staffId($request)));
    }

    public function setup(SetupRequest $request, int $game): JsonResponse
    {
        $this->games->setup($game, $request->validated('ruleset'), $request->validated('first_dealer'), ['staff' => $this->staffId($request)]);

        return ApiResponse::ok($this->state->view($game, null, true));
    }

    public function preview(HandRequest $request, int $game): JsonResponse
    {
        return ApiResponse::ok($this->games->preview($this->games->game($game), $request->safe()->except('code')));
    }

    public function hand(HandRequest $request, int $game): JsonResponse
    {
        $this->games->record($game, $request->safe()->except('code'), ['staff' => $this->staffId($request)], false);

        return ApiResponse::ok($this->state->view($game, null, true));
    }

    public function edit(HandRequest $request, int $hand): JsonResponse
    {
        $gameId = $this->games->edit($hand, $request->safe()->except('code'), $this->staffId($request));

        return ApiResponse::ok($this->state->view($gameId, null, true));
    }

    public function voidHand(VoidHandRequest $request, int $hand): JsonResponse
    {
        $gameId = $this->games->voidHand($hand, trim((string) $request->validated('reason')), $this->staffId($request));

        return ApiResponse::ok($this->state->view($gameId, null, true));
    }

    public function restoreHand(Request $request, int $hand): JsonResponse
    {
        $gameId = $this->games->restoreHand($hand, $this->staffId($request));

        return ApiResponse::ok($this->state->view($gameId, null, true));
    }

    public function approve(Request $request, int $hand): JsonResponse
    {
        $this->games->approve($hand, $this->staffId($request));

        return ApiResponse::ok(['approved' => true]);
    }

    public function end(Request $request, int $game): JsonResponse
    {
        $this->games->game($game);
        $this->games->end($game, ['staff' => $this->staffId($request)]);

        return ApiResponse::ok(['ended' => true]);
    }

    public function checks(): JsonResponse
    {
        return ApiResponse::ok($this->standings->checks());
    }

    public function decidePattern(PatternDecisionRequest $request): JsonResponse
    {
        $v = $request->validated();
        $this->standings->decidePattern((int) $v['member_id'], $v['decision'], (string) ($v['reason'] ?? ''), $this->staffId($request));

        return ApiResponse::ok(['saved' => true]);
    }

    public function removeExclusion(ExclusionRequest $request): JsonResponse
    {
        $this->standings->removeExclusion((int) $request->validated('member_id'), (string) $request->validated('season'), $this->staffId($request));

        return ApiResponse::ok(['saved' => true]);
    }

    public function award(Request $request, string $season): JsonResponse
    {
        $this->standings->award($season, $this->staffId($request));

        return ApiResponse::ok(['awarded' => true]);
    }

    public function saveRule(CustomRuleRequest $request, CustomRuleService $rules): JsonResponse
    {
        return ApiResponse::ok(['key' => $rules->save($request->validated(), $this->staffId($request))]);
    }

    public function archiveRule(Request $request, CustomRuleService $rules, int $rule): JsonResponse
    {
        $rules->archive($rule, $this->staffId($request));

        return ApiResponse::ok(['archived' => true]);
    }

    private function staffId(Request $request): int
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return (int) $staff->id;
    }
}
