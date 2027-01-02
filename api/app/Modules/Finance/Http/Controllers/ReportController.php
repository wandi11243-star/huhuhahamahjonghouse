<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Controllers;

use App\Exceptions\DomainFail;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Finance\Http\Requests\DateRangeRequest;
use App\Modules\Finance\Http\Requests\JournalListRequest;
use App\Modules\Finance\Services\JournalArchive;
use App\Modules\Finance\Services\LedgerReports;
use App\Modules\Finance\Services\SalesReport;
use App\Modules\Venue\Services\SettingsService;
use App\Support\ApiResponse;
use App\Support\PageInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(private readonly LedgerReports $reports) {}

    public function sales(DateRangeRequest $request, SettingsService $settings, SalesReport $sales): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $from = (string) $request->validated('from');
        $to = (string) $request->validated('to');
        if ($staff->role !== 'owner' && ($from !== $settings->today() || $to !== $from)) {
            throw DomainFail::forbidden('Kasir hanya bisa melihat laporan hari ini.');
        }

        return ApiResponse::ok($sales->make($from, $to));
    }

    public function profitLoss(DateRangeRequest $request): JsonResponse
    {
        return ApiResponse::ok($this->reports->profitLoss($request->validated('from'), $request->validated('to')));
    }

    public function balance(Request $request, SettingsService $settings): JsonResponse
    {
        $to = (string) $request->query('to', $settings->today());
        validator(['to' => $to], ['to' => ['date_format:Y-m-d']])->validate();

        return ApiResponse::ok($this->reports->balanceSheet($to));
    }

    public function ledger(DateRangeRequest $request): JsonResponse
    {
        return ApiResponse::ok($this->reports->ledger((string) $request->query('account'), $request->validated('from'), $request->validated('to')));
    }

    public function journals(JournalListRequest $request, JournalArchive $archive): JsonResponse
    {
        ['rows' => $rows, 'meta' => $meta] = $archive->journals($request->validated('from'), $request->validated('to'), $request->validated('type'), $request->validated('q'), PageInput::from($request));

        return ApiResponse::ok($rows, $meta);
    }

    public function cashflow(DateRangeRequest $request): JsonResponse
    {
        return ApiResponse::ok($this->reports->cashflow($request->validated('from'), $request->validated('to')));
    }
}
