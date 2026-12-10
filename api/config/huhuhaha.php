<?php

return [

    /*
    | Kunci setup pemilik. Bila diisi, POST /api/v1/staff/setup wajib mengirim kunci yang sama.
    | Isi sebelum situs dibuka ke publik, lalu boleh dikosongkan setelah pemilik dibuat.
    */
    'owner_setup_key' => env('OWNER_SETUP_KEY'),

    /*
    | Lokasi cangkang SPA. Kosong = public/app.html (hasil build). Diubah hanya oleh tes, supaya tes tidak menulis ke public/.
    */
    'spa_shell' => env('SPA_SHELL_PATH'),

];
