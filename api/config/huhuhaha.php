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

    /*
    | Alamat kasir terpisah, misalnya https://admin.huhuhahamahjonghouse.com. Bila diisi, halaman /pos dan API staf
    | hanya dibuka di alamat ini, dan domain utama menjawab 404. Kosong = kasir tetap di /pos domain utama.
    | Isi hanya setelah subdomain dan SSL-nya aktif, supaya staf tidak terkunci.
    */
    'admin_url' => env('ADMIN_URL'),

];
