<?php

declare(strict_types=1);

it('melaporkan app dan database sehat', function () {
    $this->getJson('/api/v1/health')
        ->assertOk()
        ->assertExactJson(['data' => ['app' => 'ok', 'database' => true]]);
});

it('memakai amplop error untuk rute yang tidak ada', function () {
    $this->getJson('/api/v1/tidak-ada')
        ->assertNotFound()
        ->assertJsonPath('error.code', 'tidak_ditemukan')
        ->assertJsonPath('error.message', 'Data tidak ditemukan.');
});

it('menolak metode yang salah dengan amplop error', function () {
    $this->postJson('/api/v1/health')
        ->assertStatus(405)
        ->assertJsonStructure(['error' => ['code', 'message']]);
});
