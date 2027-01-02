<?php

declare(strict_types=1);

use App\Models\DayClose;
use App\Modules\Finance\Services\Acc;
use App\Modules\Finance\Services\JournalService;
use App\Modules\Member\Services\WalletService;
use App\Modules\Venue\Services\SettingsService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    RateLimiter::clear('login');
});

it('posts balanced journals and rejects unbalanced ones', function (): void {
    $journals = app(JournalService::class);

    $id = $journals->post('2026-03-04', 'uji', null, 'ok', [[Acc::KAS, 1000, 0], [Acc::MODAL, 0, 1000]]);
    expect($id)->toBeInt()
        ->and(DB::table('journal_lines')->where('journal_id', $id)->count())->toBe(2);

    expect(fn () => $journals->post('2026-03-04', 'uji', null, 'timpang', [[Acc::KAS, 1000, 0], [Acc::MODAL, 0, 900]]))
        ->toThrow(LogicException::class);
    expect($journals->post('2026-03-04', 'uji', null, 'nol', [[Acc::KAS, 0, 0]]))->toBeNull();
});

it('flips negative amounts and nets same-line debit and credit', function (): void {
    $journals = app(JournalService::class);
    $id = $journals->post('2026-03-04', 'uji', null, 'balik', [[Acc::KAS, -500, 0], [Acc::MODAL, 0, -500], [Acc::BANK, 300, 100], [Acc::LAIN, 0, 200]]);

    $lines = DB::table('journal_lines')->where('journal_id', $id)->get()->keyBy('account');
    expect((int) $lines[Acc::KAS]->credit)->toBe(500)
        ->and((int) $lines[Acc::MODAL]->debit)->toBe(500)
        ->and((int) $lines[Acc::BANK]->debit)->toBe(200)
        ->and((int) $lines[Acc::BANK]->credit)->toBe(0);
});

it('reverses every journal of a reference', function (): void {
    $journals = app(JournalService::class);
    $journals->post('2026-03-04', 'topup', 7, 'asli', [[Acc::KAS, 1000, 0], [Acc::DEPOSIT, 0, 1000]]);
    $journals->reverse('2026-03-04', 'topup', 7, 'batal_topup', 'balik');

    expect($journals->accountBalance(Acc::KAS, '2026-03-04'))->toBe(0)
        ->and($journals->accountBalance(Acc::DEPOSIT, '2026-03-04'))->toBe(0);
});

it('lets a cashier record expenses but not owner-only entries', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));

    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'account' => '6-500', 'amount' => 25000, 'method' => 'tunai', 'memo' => 'Beli es batu'])
        ->assertCreated();
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'prive', 'amount' => 1, 'method' => 'tunai', 'memo' => 'coba'])
        ->assertForbidden();
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'account' => '4-100', 'amount' => 1000, 'method' => 'tunai', 'memo' => 'akun salah'])
        ->assertStatus(422);
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'account' => '6-500', 'amount' => 0, 'method' => 'tunai', 'memo' => 'nol'])
        ->assertStatus(422);

    expect(app(JournalService::class)->accountBalance(Acc::KAS, app(SettingsService::class)->today()))->toBe(-25000);
});

it('requires a name for other expenses and lists them by name in the profit and loss report', function (): void {
    financeActAs(financeStaff('owner', 'Pemilik'));
    $day = app(SettingsService::class)->today();
    $other = fn (int $amount, array $extra) => $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'account' => Acc::BEBAN_LAIN, 'amount' => $amount, 'method' => 'tunai', ...$extra]);

    $other(10000, ['memo' => 'Tanpa nama'])->assertStatus(422)->assertJsonPath('error.message', 'Isi nama biayanya, 3 sampai 40 huruf.');
    $other(20000, ['name' => 'Parkir', 'memo' => ''])->assertCreated();
    $other(5000, ['name' => 'parkir', 'memo' => str_repeat('a', 200)])->assertCreated();
    $other(90000, ['name' => 'Sumbangan RT', 'memo' => 'Acara 17-an'])->assertCreated();
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'account' => '6-500', 'amount' => 1000, 'method' => 'tunai', 'memo' => ''])->assertStatus(422);

    $report = $this->getJson("/api/v1/pos/finance/pl?from={$day}&to={$day}")->assertOk()->json('data');
    expect($report['other_expenses'])->toBe([['name' => 'Sumbangan RT', 'balance' => 90000], ['name' => 'Parkir', 'balance' => 25000]])
        ->and($report['total_opex'])->toBe(115000);
});

it('blocks floor staff and anonymous users from finance', function (): void {
    $this->getJson('/api/v1/pos/finance/accounts')->assertStatus(401);
    financeActAs(financeStaff('floor', 'Lantai'));
    $this->getJson('/api/v1/pos/finance/accounts')->assertForbidden();
});

it('keeps reports owner-only', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));
    $day = app(SettingsService::class)->today();

    foreach (['pl', 'ledger', 'journals', 'cashflow'] as $report) {
        $this->getJson("/api/v1/pos/finance/{$report}?from={$day}&to={$day}&account=1-100")->assertForbidden();
    }
    $this->getJson('/api/v1/pos/finance/balance')->assertForbidden();
    $this->postJson('/api/v1/pos/finance/manual', [])->assertForbidden();

    $accounts = $this->getJson('/api/v1/pos/finance/accounts')->assertOk()->json('data');
    expect(array_unique(array_column($accounts, 'type')))->toBe(['beban'])
        ->and($accounts[0])->not->toHaveKey('balance');
});

it('runs the full money scenario: capital, top-ups, refund, balanced books', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $cashier = financeStaff('kasir', 'Sari', '222222');
    $day = app(SettingsService::class)->today();
    $p0 = financeMember('P0');
    $p1 = financeMember('P1');

    financeActAs($owner);
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'modal', 'amount' => 5000000, 'method' => 'bank', 'memo' => 'Modal awal'])->assertCreated();
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'pindah', 'amount' => 500000, 'direction' => 'ke_kas', 'memo' => 'Uang laci'])->assertCreated();

    financeActAs($cashier, '222222');
    $top = $this->postJson("/api/v1/pos/members/{$p0->id}/topup", ['amount' => 500000, 'method' => 'tunai'])->assertCreated();
    expect($top->json('data.bonus'))->toBe(50000)->and($top->json('data.balance'))->toBe(550000);
    $this->postJson("/api/v1/pos/members/{$p1->id}/topup", ['amount' => 600000, 'method' => 'qris'])->assertCreated();
    $this->postJson("/api/v1/pos/members/{$p1->id}/topup", ['amount' => 2000000, 'method' => 'tunai'])->assertStatus(409);
    $this->postJson("/api/v1/pos/members/{$p1->id}/topup", ['amount' => 10000, 'method' => 'tunai'])->assertStatus(422);
    $this->postJson("/api/v1/pos/members/{$p0->id}/refund", ['amount' => 1000, 'method' => 'tunai', 'reason' => 'coba'])->assertForbidden();
    $this->postJson("/api/v1/pos/members/{$p0->id}/points", ['points' => 10, 'note' => 'coba'])->assertForbidden();

    financeActAs($owner);
    $this->postJson("/api/v1/pos/members/{$p1->id}/refund", ['amount' => 100000, 'method' => 'bank', 'reason' => 'Pindah kota'])->assertOk();
    $this->postJson("/api/v1/pos/members/{$p1->id}/refund", ['amount' => 99999999, 'method' => 'bank', 'reason' => 'terlalu besar'])->assertStatus(422);
    $this->postJson("/api/v1/pos/members/{$p0->id}/points", ['points' => 30, 'note' => 'Bonus pembukaan'])->assertOk();
    $this->postJson("/api/v1/pos/members/{$p0->id}/points", ['points' => -31, 'note' => 'terlalu banyak'])->assertStatus(409);

    $wallet = app(WalletService::class);
    expect($wallet->balanceOf($p0->id))->toBe(550000)
        ->and($wallet->balanceOf($p1->id))->toBe(600000 + 60000 - 100000)
        ->and($wallet->pointsOf($p0->id))->toBe(30);

    $bs = $this->getJson("/api/v1/pos/finance/balance?to={$day}")->assertOk()->json('data');
    expect($bs['balanced'])->toBeTrue()
        ->and($bs['deposit_check']['ledger'])->toBe($bs['deposit_check']['members'])
        ->and($bs['deposit_check']['members'])->toBe(550000 + 560000);

    $journals = $this->getJson("/api/v1/pos/finance/journals?from={$day}&to={$day}")->assertOk()->json('data');
    expect($journals)->not->toBeEmpty();
    foreach ($journals as $j) {
        expect(array_sum(array_column($j['lines'], 'debit')))->toBe(array_sum(array_column($j['lines'], 'credit')));
    }

    $pl = $this->getJson("/api/v1/pos/finance/pl?from={$day}&to={$day}")->assertOk()->json('data');
    expect($pl['net'])->toBe($pl['gross'] - $pl['total_opex']);

    $ledger = $this->getJson("/api/v1/pos/finance/ledger?from={$day}&to={$day}&account=1-100")->assertOk()->json('data');
    expect($ledger['closing'])->toBe($ledger['opening'] + array_sum(array_column($ledger['lines'], 'debit')) - array_sum(array_column($ledger['lines'], 'credit')));

    $flow = $this->getJson("/api/v1/pos/finance/cashflow?from={$day}&to={$day}")->assertOk()->json('data');
    expect($flow['rows'])->not->toBeEmpty();
});

it('applies the QRIS fee only above the free limit', function (): void {
    $s = app(SettingsService::class)->all();

    expect(Acc::mdrFee(500000, $s))->toBe(0)
        ->and(Acc::mdrFee(600000, $s))->toBe(1800);
});

it('computes tiers from spend', function (): void {
    $wallet = app(WalletService::class);

    expect($wallet->tierFor(0)['key'])->toBe('member')
        ->and($wallet->tierFor(0)['next']['name'])->toBe('Silver')
        ->and($wallet->tierFor(1000000)['key'])->toBe('silver')
        ->and($wallet->tierFor(3500000)['key'])->toBe('gold')
        ->and($wallet->tierFor(3500000)['next'])->toBeNull();
});

it('closes the cashier per payment method, books the cash difference, locks writes and reopens by owner only', function (): void {
    $owner = financeStaff('owner', 'Pemilik');
    $cashier = financeStaff('kasir', 'Sari', '222222');
    $day = app(SettingsService::class)->today();
    $member = financeMember('P0');

    financeActAs($owner);
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'modal', 'amount' => 1000000, 'method' => 'tunai', 'memo' => 'Modal laci'])->assertCreated();

    financeActAs($cashier, '222222');
    $this->postJson('/api/v1/pos/shifts/open', ['opening_cash' => 1000000])->assertSuccessful();
    foreach ([['tunai', 300000], ['qris', 200000], ['transfer', 150000]] as [$method, $amount]) {
        $this->postJson("/api/v1/pos/members/{$member->id}/topup", ['amount' => $amount, 'method' => $method])->assertSuccessful();
    }

    // POS tunai = modal laci + kas masuk - kas keluar, yaitu isi laci yang seharusnya. Setor modal lewat buku tidak ikut.
    $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'amount' => 50000, 'method' => 'tunai', 'account' => '6-100', 'memo' => 'Es batu'])->assertCreated();
    expect($this->getJson('/api/v1/pos/finance/close')->assertOk()->json('data.pos'))->toBe(['tunai' => 1250000, 'qris' => 200000, 'transfer' => 150000, 'edc' => 0]);

    $close = fn (array $actual, string $note = '') => $this->postJson('/api/v1/pos/finance/close', ['actual' => $actual, 'note' => $note]);
    $close(['tunai' => 1250000, 'qris' => 200000])->assertStatus(422);
    $close(['tunai' => 1240000, 'qris' => 200000, 'transfer' => 150000])->assertStatus(422);
    $close(['tunai' => 1248000, 'qris' => 200000, 'transfer' => 150000, 'lain' => 1])->assertStatus(422);
    $closed = $close(['tunai' => 1248000, 'qris' => 200000, 'transfer' => 150000, 'edc' => null])->assertOk()->json('data');
    expect($closed['lines'][0])->toBe(['method' => 'tunai', 'pos' => 1250000, 'actual' => 1248000])
        ->and($closed['lines'])->toHaveCount(4)->and($closed['open_shifts'])->toBe([])
        ->and(DayClose::query()->where('day', $day)->value('closed'))->toBeTrue();

    $close(['tunai' => 1248000, 'qris' => 200000, 'transfer' => 150000])->assertStatus(409);
    $this->postJson("/api/v1/pos/members/{$member->id}/topup", ['amount' => 100000, 'method' => 'tunai'])->assertStatus(409);
    $this->postJson('/api/v1/pos/finance/reopen', ['day' => $day])->assertForbidden();
    $this->getJson('/api/v1/pos/finance/close?day=2020-01-01')->assertForbidden();

    $cash = function () use ($day): int {
        $bs = $this->getJson("/api/v1/pos/finance/balance?to={$day}")->assertOk()->json('data');
        expect($bs['balanced'])->toBeTrue();

        return collect($bs['assets'])->firstWhere('code', Acc::KAS)['balance'];
    };
    financeActAs($owner);
    expect($cash())->toBe(1248000);
    $this->postJson('/api/v1/pos/finance/reopen', ['day' => $day])->assertOk();
    $this->postJson('/api/v1/pos/finance/reopen', ['day' => $day])->assertStatus(409);

    // Ditutup ulang: angka POS tidak berubah, dan hanya perubahan selisihnya yang dibukukan.
    expect($this->getJson('/api/v1/pos/finance/close')->json('data.pos.tunai'))->toBe(1250000);
    $close(['tunai' => 1249000, 'qris' => 190000, 'transfer' => 150000], 'QRIS belum masuk')->assertOk();
    expect($cash())->toBe(1249000);
    $this->getJson('/api/v1/pos/finance/closes')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.diff', fn (mixed $v): bool => (int) $v === -11000);
});

it('manages accounts and system accounts cannot be disabled', function (): void {
    financeActAs(financeStaff('owner', 'Pemilik'));

    $this->postJson('/api/v1/pos/finance/accounts', ['create' => true, 'code' => '6-123', 'name' => 'Parkir', 'type' => 'beban'])->assertOk();
    $this->postJson('/api/v1/pos/finance/accounts', ['create' => true, 'code' => '6-123', 'name' => 'Parkir lagi', 'type' => 'beban'])->assertStatus(422);
    $this->postJson('/api/v1/pos/finance/accounts', ['create' => true, 'code' => '1-1300', 'name' => 'Salah', 'type' => 'aset'])->assertStatus(422)
        ->assertJsonPath('error.message', 'Kode harus 1 angka, tanda strip, lalu 3 angka. Contoh: 1-300.');
    $this->postJson('/api/v1/pos/finance/accounts', ['code' => '6-123', 'name' => 'Parkir motor', 'active' => false])->assertOk();
    $this->postJson('/api/v1/pos/finance/accounts', ['code' => Acc::KAS, 'name' => 'Kas', 'active' => false])->assertStatus(409);
    $this->postJson('/api/v1/pos/finance/accounts', ['code' => '9-999', 'name' => 'Hantu'])->assertNotFound();
});

it('accepts balanced manual journals only', function (): void {
    financeActAs(financeStaff('owner', 'Pemilik'));

    $ok = ['memo' => 'Koreksi', 'lines' => [['account' => '1-100', 'debit' => 5000, 'credit' => 0], ['account' => '4-400', 'debit' => 0, 'credit' => 5000]]];
    $this->postJson('/api/v1/pos/finance/manual', $ok)->assertCreated();

    $bad = $ok;
    $bad['lines'][1]['credit'] = 4000;
    $this->postJson('/api/v1/pos/finance/manual', $bad)->assertStatus(422);

    $unknown = $ok;
    $unknown['lines'][1]['account'] = '9-999';
    $this->postJson('/api/v1/pos/finance/manual', $unknown)->assertStatus(422);
});

it('returns 404 for an unknown member on top-up', function (): void {
    financeActAs(financeStaff('kasir', 'Sari'));

    $this->postJson('/api/v1/pos/members/99999/topup', ['amount' => 100000, 'method' => 'tunai'])->assertNotFound();
});

it('lets only the owner delete a self-typed record, adjusts the reports, and restores it', function (): void {
    $owner = financeStaff('owner', 'Bos');
    financeActAs(financeStaff('kasir', 'Sari'));
    $id = (int) $this->postJson('/api/v1/pos/finance/cash', ['type' => 'biaya', 'account' => '6-300', 'amount' => 50000, 'memo' => 'Listrik', 'method' => 'tunai'])->assertCreated()->json('data.journal_id');
    $this->postJson("/api/v1/pos/finance/journals/{$id}/delete", ['reason' => 'Dobel'])->assertForbidden();

    financeActAs($owner);
    $day = app(SettingsService::class)->today();
    $cost = fn (): int => (int) DB::table('journal_lines')->where('account', '6-300')->sum(DB::raw('debit - credit'));
    $list = fn (string $q = '') => $this->getJson("/api/v1/pos/finance/journals?from={$day}&to={$day}{$q}")->assertOk();
    $list('&type=sendiri&q=listrik')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.own', true);
    $list('&q=100%25')->assertJsonPath('meta.total', 0);
    $this->postJson("/api/v1/pos/finance/journals/{$id}/delete", [])->assertStatus(422);

    // Hari yang sudah ditutup harus dibuka dulu.
    DB::table('day_closes')->insert(['day' => $day, 'cash_system' => 0, 'cash_counted' => 0, 'qris_system' => 0, 'qris_counted' => 0, 'closed' => true, 'occurred_at' => now()]);
    $this->postJson("/api/v1/pos/finance/journals/{$id}/delete", ['reason' => 'Dobel'])->assertStatus(409);
    DB::table('day_closes')->update(['closed' => false]);

    $this->postJson("/api/v1/pos/finance/journals/{$id}/delete", ['reason' => 'Dobel'])->assertOk();
    $this->postJson("/api/v1/pos/finance/journals/{$id}/delete", ['reason' => 'Dobel'])->assertNotFound();
    expect($cost())->toBe(0);
    $list()->assertJsonPath('meta.total', 0);
    $gone = $this->getJson('/api/v1/pos/finance/deleted')->assertOk()->assertJsonPath('data.0.reason', 'Dobel')->assertJsonPath('data.0.deleted_name', 'Bos')->json('data.0');
    expect($gone['lines'][0]['debit'])->toBe(50000)->and($gone['lines'][0]['name'])->not->toBe('');

    $this->postJson("/api/v1/pos/finance/deleted/{$gone['id']}/restore")->assertOk();
    $this->postJson("/api/v1/pos/finance/deleted/{$gone['id']}/restore")->assertStatus(409);
    expect($cost())->toBe(50000)->and(DB::table('journals')->where('id', $id)->value('memo'))->toContain('Listrik');
    $this->getJson('/api/v1/pos/finance/deleted')->assertOk()->assertJsonPath('meta.total', 0);
});

it('refuses to delete a record that belongs to a sale, a purchase or a deposit', function (): void {
    financeActAs(financeStaff('owner', 'Bos'));
    $id = app(JournalService::class)->post(app(SettingsService::class)->today(), 'tagihan', 1, 'Tagihan #1', [[Acc::KAS, 1000, 0], [Acc::LAIN, 0, 1000]]);
    $this->postJson("/api/v1/pos/finance/journals/{$id}/delete", ['reason' => 'Coba'])->assertStatus(409);
    expect(DB::table('journals')->where('id', $id)->exists())->toBeTrue();
});
