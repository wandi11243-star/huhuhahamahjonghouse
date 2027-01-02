<?php

declare(strict_types=1);

namespace App\Modules\Finance\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Finance\Http\Requests\AccountRequest;
use App\Modules\Finance\Http\Requests\CashTransactionRequest;
use App\Modules\Finance\Http\Requests\DeleteJournalRequest;
use App\Modules\Finance\Http\Requests\ManualJournalRequest;
use App\Modules\Finance\Services\CashBook;
use App\Modules\Finance\Services\JournalArchive;
use App\Modules\Finance\Services\LedgerReports;
use App\Support\ApiResponse;
use App\Support\PageInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FinanceController extends Controller
{
    public function __construct(private readonly CashBook $book, private readonly LedgerReports $reports) {}

    public function cash(CashTransactionRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $id = $this->book->record($request->validated(), $staff);

        return ApiResponse::ok(['journal_id' => $id], status: 201);
    }

    public function manual(ManualJournalRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $id = $this->book->manual((string) $request->validated('memo'), $request->validated('lines'), $staff);

        return ApiResponse::ok(['journal_id' => $id], status: 201);
    }

    public function deleteJournal(DeleteJournalRequest $request, JournalArchive $archive, int $journal): JsonResponse
    {
        $archive->delete($journal, trim((string) $request->validated('reason')), (int) $request->user('staff')->id);

        return ApiResponse::ok(['deleted' => true]);
    }

    public function deletedJournals(Request $request, JournalArchive $archive): JsonResponse
    {
        ['rows' => $rows, 'meta' => $meta] = $archive->page(PageInput::from($request));

        return ApiResponse::ok($rows, $meta);
    }

    public function restoreJournal(Request $request, JournalArchive $archive, int $deleted): JsonResponse
    {
        $archive->restore($deleted, (int) $request->user('staff')->id);

        return ApiResponse::ok(['restored' => true]);
    }

    public function accounts(Request $request): JsonResponse
    {
        $rows = $this->reports->balances(null, null);
        if ($request->user('staff')->role !== 'owner') {
            $rows = array_map(
                fn (array $r): array => ['code' => $r['code'], 'name' => $r['name'], 'type' => $r['type'], 'active' => $r['active']],
                array_values(array_filter($rows, fn (array $r): bool => $r['type'] === 'beban')),
            );
        }

        return ApiResponse::ok($rows);
    }

    public function saveAccount(AccountRequest $request): JsonResponse
    {
        $this->book->saveAccount($request->validated());

        return ApiResponse::ok(['ok' => true]);
    }
}
