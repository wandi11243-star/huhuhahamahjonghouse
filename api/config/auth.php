<?php

use App\Models\Member;
use App\Models\Staff;

/*
| Dua jenis akun yang masuk lewat PIN, masing-masing punya guard sendiri pada session yang sama:
|   staff  = pemilik, kasir, staf lantai (sesi 16 jam)
|   member = pemain (sesi 90 hari)
| Batas umur sesi ditegakkan oleh App\Auth\AuthSessions. Tidak ada reset kata sandi lewat email.
*/
return [

    'defaults' => [
        'guard' => 'staff',
        'passwords' => null,
    ],

    'guards' => [
        'staff' => [
            'driver' => 'session',
            'provider' => 'staff',
        ],
        'member' => [
            'driver' => 'session',
            'provider' => 'members',
        ],
    ],

    'providers' => [
        'staff' => [
            'driver' => 'eloquent',
            'model' => Staff::class,
        ],
        'members' => [
            'driver' => 'eloquent',
            'model' => Member::class,
        ],
        // Tidak dipakai guard mana pun. Generator OpenAPI (Scramble) membaca provider bernama `users` untuk menebak
        // tipe `$request->user()`; tanpa ini ia mencari kelas User bawaan Laravel yang tidak ada di sini.
        'users' => [
            'driver' => 'eloquent',
            'model' => Staff::class,
        ],
    ],

    'passwords' => [],

    'password_timeout' => env('AUTH_PASSWORD_TIMEOUT', 10800),

];
