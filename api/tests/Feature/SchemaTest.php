<?php

declare(strict_types=1);

use App\Models\Hand;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

const NOW = '2026-12-06 10:00:00.000';

function makeStaff(string $name = 'Kasir A'): int
{
    return (int) DB::table('staff')->insertGetId([
        'name' => $name, 'role' => 'kasir', 'pin_hash' => 'x', 'created_at' => NOW,
    ]);
}

function makeMember(string $nickname = 'Naga', string $phone = '081200000001'): int
{
    return (int) DB::table('members')->insertGetId([
        'name' => 'Budi', 'nickname' => $nickname, 'phone' => $phone, 'member_code' => 'C'.$phone,
        'pin_hash' => 'x', 'agreed_at' => NOW, 'created_at' => NOW,
    ]);
}

function makeTable(string $code = 'm1'): int
{
    $type = DB::table('table_types')->insertGetId([
        'name' => 'T'.$code, 'rate_weekday' => 1, 'rate_weekend' => 1, 'rate_holiday' => 1,
    ]);

    return (int) DB::table('venue_tables')->insertGetId(['name' => 'Meja '.$code, 'code' => $code, 'type_id' => $type]);
}

it('membuat seluruh tabel aplikasi', function () {
    $expected = [
        'settings', 'staff', 'members', 'nfc_tags', 'table_types', 'venue_tables', 'packages', 'happy_hours', 'holidays',
        'discount_presets', 'table_sessions', 'partners', 'products', 'menu_categories', 'stock_moves', 'purchases',
        'partner_settlements', 'bills', 'bill_items', 'bill_adjustments', 'payments', 'deposit_moves', 'loyalty_moves',
        'rewards', 'vouchers', 'hour_packs', 'hour_moves', 'shifts', 'attendance', 'table_calls', 'queue_entries',
        'accounts', 'journals', 'journal_lines', 'day_closes', 'reservations', 'games', 'game_seats', 'hands',
        'hand_scores', 'game_log', 'checks', 'rank_exclusions', 'events', 'event_players', 'event_rounds',
        'season_awards', 'audit_log', 'sessions',
    ];
    foreach ($expected as $table) {
        expect(Schema::hasTable($table))->toBeTrue("tabel {$table} tidak ada");
    }
});

it('menolak nickname kembar tanpa peduli huruf besar kecil', function () {
    makeMember('Naga', '081200000001');
    makeMember('NAGA', '081200000002');
})->throws(QueryException::class);

it('hanya mengizinkan satu sesi berjalan per meja', function () {
    $table = makeTable();
    DB::table('table_sessions')->insert(['table_id' => $table, 'started_at' => NOW]);

    expect(fn () => DB::table('table_sessions')->insert(['table_id' => $table, 'started_at' => NOW]))
        ->toThrow(QueryException::class);
});

it('membolehkan meja dibuka lagi setelah sesi sebelumnya selesai', function () {
    $table = makeTable();
    DB::table('table_sessions')->insert(['table_id' => $table, 'started_at' => NOW, 'ended_at' => NOW]);
    DB::table('table_sessions')->insert(['table_id' => $table, 'started_at' => NOW, 'ended_at' => NOW]);
    DB::table('table_sessions')->insert(['table_id' => $table, 'started_at' => NOW]);

    expect(DB::table('table_sessions')->count())->toBe(3);
});

it('hanya mengizinkan satu shift terbuka per staf', function () {
    $staff = makeStaff();
    DB::table('shifts')->insert(['staff_id' => $staff, 'opened_at' => NOW, 'opening_cash' => 100000]);

    expect(fn () => DB::table('shifts')->insert(['staff_id' => $staff, 'opened_at' => NOW, 'opening_cash' => 0]))
        ->toThrow(QueryException::class);

    DB::table('shifts')->where('staff_id', $staff)->update(['closed_at' => NOW]);
    DB::table('shifts')->insert(['staff_id' => $staff, 'opened_at' => NOW, 'opening_cash' => 0]);
    expect(DB::table('shifts')->count())->toBe(2);
});

it('hanya mengizinkan satu game berjalan per meja', function () {
    $table = makeTable();
    DB::table('games')->insert(['table_id' => $table, 'started_at' => NOW]);

    expect(fn () => DB::table('games')->insert(['table_id' => $table, 'started_at' => NOW]))
        ->toThrow(QueryException::class);

    DB::table('games')->where('table_id', $table)->update(['status' => 'selesai']);
    DB::table('games')->insert(['table_id' => $table, 'started_at' => NOW]);
    expect(DB::table('games')->count())->toBe(2);
});

it('menjaga satu orang per kursi dan satu member di satu tempat selama belum pergi', function () {
    $game = DB::table('games')->insertGetId(['started_at' => NOW]);
    $other = DB::table('games')->insertGetId(['started_at' => NOW]);
    $a = makeMember('A', '081200000011');
    $b = makeMember('B', '081200000012');

    $seat = fn (int $g, int $s, ?int $m) => DB::table('game_seats')->insert([
        'game_id' => $g, 'seat' => $s, 'member_id' => $m, 'joined_at' => NOW,
    ]);
    $seat($game, 0, $a);

    expect(fn () => $seat($game, 0, $b))->toThrow(QueryException::class);       // kursi terisi
    expect(fn () => $seat($other, 1, $a))->toThrow(QueryException::class);      // member sudah duduk di game lain

    DB::table('game_seats')->where('member_id', $a)->update(['left_at' => NOW]);
    $seat($other, 1, $a);                                                         // sudah pergi: boleh pindah
    $seat($game, 0, $b);                                                          // kursi kosong: boleh diisi
    expect(DB::table('game_seats')->count())->toBe(3);
});

it('menegakkan kunci asing', function () {
    expect(fn () => DB::table('bills')->insert(['session_id' => 999999, 'opened_at' => NOW]))
        ->toThrow(QueryException::class);
});

it('mengisi default JSON dan mengembalikannya sebagai array', function () {
    $game = DB::table('games')->insertGetId(['started_at' => NOW]);
    $hand = DB::table('hands')->insertGetId(['game_id' => $game, 'number' => 1, 'kind' => 'seri', 'occurred_at' => NOW]);

    $row = Hand::findOrFail($hand);
    expect($row->detail)->toBe([])->and($row->scores)->toBe([0, 0, 0, 0]);
});

it('menyimpan uang sebagai bilangan bulat 64-bit', function () {
    $staff = makeStaff();
    $big = 9_000_000_000_000;
    $shift = DB::table('shifts')->insertGetId(['staff_id' => $staff, 'opened_at' => NOW, 'opening_cash' => $big]);

    expect((int) DB::table('shifts')->where('id', $shift)->value('opening_cash'))->toBe($big);
});

it('menyimpan data awal sekali walau seeder dijalankan berulang', function () {
    $this->seed(DatabaseSeeder::class);
    $first = collect(['settings', 'accounts', 'table_types', 'venue_tables', 'packages', 'happy_hours', 'holidays',
        'discount_presets', 'hour_packs', 'menu_categories', 'partners', 'products', 'rewards'])
        ->mapWithKeys(fn (string $t) => [$t => DB::table($t)->count()]);

    $this->seed(DatabaseSeeder::class);

    foreach ($first as $table => $count) {
        expect(DB::table($table)->count())->toBe($count, "tabel {$table} berubah setelah seeder kedua");
    }
    expect($first['accounts'])->toBe(28)
        ->and($first['venue_tables'])->toBe(7)
        ->and($first['products'])->toBe(19)
        ->and($first['rewards'])->toBe(4)
        ->and($first['menu_categories'])->toBe(7);
});

it('tidak menimpa pengaturan yang sudah diubah pemilik', function () {
    $this->seed(DatabaseSeeder::class);
    DB::table('settings')->where('name', 'venue_name')->update(['value' => 'Rumah Mahjong Saya']);

    $this->seed(DatabaseSeeder::class);

    expect(DB::table('settings')->where('name', 'venue_name')->value('value'))->toBe('Rumah Mahjong Saya');
});

it('menghubungkan data awal dengan benar', function () {
    $this->seed(DatabaseSeeder::class);

    $typeIds = DB::table('table_types')->pluck('id', 'name');
    $happy = DB::table('happy_hours')->first();
    $rates = json_decode($happy->rates, true);
    expect($rates[(string) $typeIds['Regular']])->toBe(40000)->and($rates[(string) $typeIds['VIP']])->toBe(55000);

    $wedang = DB::table('products')->where('name', 'Wedang jahe')->value('id');
    expect(DB::table('rewards')->where('name', 'Gratis wedang jahe')->value('product_id'))->toBe($wedang);

    // Makanan tetangga menumpang di stasiun "tetangga" dan punya mitra.
    expect(DB::table('products')->where('station', 'tetangga')->whereNull('partner_id')->count())->toBe(0);
});
