<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Permainan. Tidak ada kolom uang di sini, dan memang tidak boleh ada.
// Satu game = satu kelompok pemain di satu meja dengan satu aturan. Kursi 0..3 tetap; dealer berpindah tiap hand.
return new class extends Migration
{
    public function up(): void
    {
        // event_id mendapat kunci asing di migration terakhir (tabel events dibuat sesudah ini).
        Schema::create('games', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('table_id')->nullable()->constrained('venue_tables');
            $table->foreignId('session_id')->nullable()->constrained('table_sessions');
            $table->unsignedBigInteger('event_id')->nullable();
            $table->unsignedSmallInteger('event_round')->nullable();
            $table->string('ruleset', 32)->default('orama108');
            $table->enum('status', ['main', 'selesai', 'batal'])->default('main');
            $table->unsignedTinyInteger('first_dealer')->default(0);
            $table->dateTime('started_at', 3)->index('games_time');
            $table->dateTime('ended_at', 3)->nullable();
            // Satu game berjalan per meja.
            $table->unsignedBigInteger('playing_table_id')->nullable()
                ->storedAs("CASE WHEN status = 'main' THEN table_id END")->unique('one_game_per_table');
        });

        Schema::create('game_seats', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games');
            $table->unsignedTinyInteger('seat'); // 0..3, dicek di aplikasi
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->string('guest_name', 64)->nullable();
            $table->dateTime('joined_at', 3);
            $table->dateTime('left_at', 3)->nullable();
            // Satu orang per kursi, dan satu member hanya boleh duduk di satu tempat, selama belum pergi.
            $table->string('live_seat_key', 24)->nullable()
                ->storedAs("CASE WHEN left_at IS NULL THEN CONCAT(game_id, '-', seat) END")->unique('one_seat_live');
            $table->unsignedBigInteger('live_member_id')->nullable()
                ->storedAs('CASE WHEN left_at IS NULL THEN member_id END')->unique('one_member_live');
        });

        // kind: menang, seri, kong, penalti, manual (skor bebas). status tunda = hand besar menunggu cek staf.
        Schema::create('hands', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games');
            $table->unsignedSmallInteger('number'); // urutan hand dalam game (dulu "no")
            $table->enum('kind', ['menang', 'seri', 'kong', 'penalti', 'manual']);
            $table->unsignedTinyInteger('round_wind')->default(0);
            $table->unsignedTinyInteger('dealer')->default(0);
            $table->unsignedTinyInteger('winner')->nullable();
            $table->unsignedTinyInteger('from_seat')->nullable();
            $table->integer('faan')->default(0);
            $table->json('detail')->default(DB::raw('(JSON_OBJECT())'));
            $table->json('scores')->default(DB::raw('(JSON_ARRAY(0,0,0,0))'));
            $table->enum('status', ['final', 'tunda', 'batal'])->default('final');
            $table->foreignId('recorded_by_member')->nullable()->constrained('members');
            $table->foreignId('recorded_by_staff')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
            $table->dateTime('edited_at', 3)->nullable();
        });

        // Skor per member per hand, untuk peringkat. Tamu tidak masuk.
        Schema::create('hand_scores', function (Blueprint $table): void {
            $table->foreignId('hand_id')->constrained('hands');
            $table->foreignId('member_id')->constrained('members');
            $table->unsignedTinyInteger('seat');
            $table->integer('points');
            $table->boolean('won')->default(false);
            $table->primary(['hand_id', 'seat']);
        });

        Schema::create('game_log', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games');
            $table->string('message', 500);
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
        });

        // Perlu dicek: pola main yang tidak biasa. Belum tentu ada yang salah.
        Schema::create('checks', function (Blueprint $table): void {
            $table->id();
            $table->string('kind', 32);
            $table->foreignId('member_id')->nullable()->constrained('members');
            $table->unsignedBigInteger('ref_id')->nullable();
            $table->string('detail', 1000)->default('');
            $table->enum('status', ['baru', 'abaikan', 'keluarkan'])->default('baru');
            $table->dateTime('created_at', 3);
            $table->foreignId('decided_by')->nullable()->constrained('staff');
            $table->dateTime('decided_at', 3)->nullable();
        });

        // Member yang dikeluarkan dari peringkat satu musim (keputusan pemilik setelah dicek).
        Schema::create('rank_exclusions', function (Blueprint $table): void {
            $table->foreignId('member_id')->constrained('members');
            $table->string('season', 8);
            $table->string('reason')->default('');
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->dateTime('occurred_at', 3);
            $table->primary(['member_id', 'season']);
        });
    }

    public function down(): void
    {
        foreach (['rank_exclusions', 'checks', 'game_log', 'hand_scores', 'hands', 'game_seats', 'games'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
