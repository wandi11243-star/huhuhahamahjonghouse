<?php

/*
 * CORS. SPA dan API satu domain (same-origin), jadi tidak ada asal lain yang perlu diizinkan.
 * Bawaan Laravel adalah `Access-Control-Allow-Origin: *` untuk api/*; OWASP ZAP menandainya (plugin 10098).
 * Bila suatu hari ada klien di domain lain, isi CORS_ALLOWED_ORIGINS (dipisah koma) dan aktifkan
 * supports_credentials hanya bila memang perlu cookie.
 */
return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
