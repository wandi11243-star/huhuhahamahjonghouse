<?php

declare(strict_types=1);

namespace App\Modules\Game\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Game\Http\Requests\RankHideRequest;
use App\Modules\Game\Http\Requests\RankResetRequest;
use App\Modules\Game\Services\RankAdmin;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Peringkat untuk pemilik: poin member, reset, sembunyikan skor satu game, dan riwayat perubahannya.
 */
class RankController extends Controller
{
    public function __construct(private readonly RankAdmin $ranks) {}

    public function index(Request $request): JsonResponse
    {
        $q = $this->query($request);

        return ApiResponse::ok($this->ranks->overview($q['period'], $q['board']));
    }

    public function member(Request $request, int $member): JsonResponse
    {
        $q = $this->query($request);

        return ApiResponse::ok($this->ranks->memberGames($member, $q['period'], $q['board']));
    }

    public function reset(RankResetRequest $request): JsonResponse
    {
        $v = $request->validated();
        $id = $this->ranks->reset($v['scope'], isset($v['member_id']) ? (int) $v['member_id'] : null, (string) ($v['reason'] ?? ''), $this->staffId($request));

        return ApiResponse::ok(['id' => $id]);
    }

    public function hide(RankHideRequest $request): JsonResponse
    {
        $v = $request->validated();

        return ApiResponse::ok(['id' => $this->ranks->hide((int) $v['member_id'], (int) $v['game_id'], (string) ($v['reason'] ?? ''), $this->staffId($request))]);
    }

    public function undo(Request $request, int $change): JsonResponse
    {
        $this->ranks->undo($change, $this->staffId($request));

        return ApiResponse::ok(['undone' => true]);
    }

    /**
     * @return array{period: string, board: string|null}
     */
    private function query(Request $request): array
    {
        $q = validator($request->query(), [
            'period' => ['nullable', 'in:'.implode(',', RankAdmin::PERIODS)], 'board' => ['nullable', 'string', 'max:20'],
        ])->validate();

        return ['period' => $q['period'] ?? 'malam', 'board' => $q['board'] ?? null];
    }

    private function staffId(Request $request): int
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');

        return (int) $staff->id;
    }
}
