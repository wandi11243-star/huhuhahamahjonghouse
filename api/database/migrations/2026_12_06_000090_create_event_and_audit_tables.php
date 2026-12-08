<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Acara: turnamen dan main bareng komunitas. Hadiah tidak boleh bernilai uang.
        Schema::create('events', function (Blueprint $table): void {
            $table->id();
            $table->enum('kind', ['turnamen', 'komunitas']);
            $table->string('name');
            $table->dateTime('starts_at', 3);
            $table->string('ruleset', 32)->default('orama108');
            $table->unsignedSmallInteger('rounds')->default(3);
            $table->unsignedSmallInteger('hands_per_round')->default(8);
            $table->unsignedSmallInteger('max_players')->default(16);
            $table->json('table_ids')->default(DB::raw('(JSON_ARRAY())'));
            $table->string('prize')->default('');
            $table->boolean('public_signup')->default(true);
            $table->enum('status', ['draf', 'daftar', 'main', 'selesai'])->default('daftar');
            $table->string('note', 1000)->default('');
            $table->dateTime('created_at', 3);
        });

        Schema::create('event_players', function (Blueprint $table): void {
            $table->foreignId('event_id')->constrained('events');
            $table->foreignId('member_id')->constrained('members');
            $table->enum('status', ['daftar', 'hadir', 'batal'])->default('daftar');
            $table->dateTime('created_at', 3);
            $table->primary(['event_id', 'member_id']);
        });

        Schema::create('event_rounds', function (Blueprint $table): void {
            $table->foreignId('event_id')->constrained('events');
            $table->unsignedSmallInteger('number'); // dulu "no"
            $table->enum('status', ['main', 'selesai'])->default('main');
            $table->dateTime('started_at', 3);
            $table->primary(['event_id', 'number']);
        });

        Schema::create('season_awards', function (Blueprint $table): void {
            $table->string('season', 8);
            $table->unsignedSmallInteger('place'); // peringkat (dulu "rank", kata terlarang di MySQL 8)
            $table->foreignId('member_id')->constrained('members');
            $table->integer('points');
            $table->integer('rounds');
            $table->string('prize');
            $table->dateTime('awarded_at', 3);
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->primary(['season', 'place']);
        });

        Schema::create('audit_log', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('staff_id')->nullable()->constrained('staff');
            $table->string('action', 64);
            $table->string('detail', 1000)->default('');
            $table->dateTime('occurred_at', 3);
        });
    }

    public function down(): void
    {
        foreach (['audit_log', 'season_awards', 'event_rounds', 'event_players', 'events'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
