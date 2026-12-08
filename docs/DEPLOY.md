# Deploy ke huhuhahamahjonghouse.com

Satu domain, satu aplikasi: Laravel (API) menyajikan juga build Nuxt (SPA) dari `public/`. Hosting: cPanel Rumahweb
(Apache + PHP 8.4 + MariaDB). Deploy **selalu manual**: GitHub Actions → **Deploy** → Run workflow. Tidak ada deploy
otomatis saat push. Agen (Claude) tidak menyentuh server; langkah di cPanel dikerjakan pemilik.

## Cara kerja deploy

1. **Cek CI:** commit yang dideploy harus punya run `CI` yang hijau. Kalau belum, deploy berhenti.
2. **Build:** `nuxt generate`, hasilnya disalin ke `api/public/`, dan hash commit ditulis ke `public/build.txt`.
3. **Unggah lewat FTPS** isi `api/` (tiga kali percobaan). Tidak diunggah: `vendor/`, `.env*`, `tests/`, `build/`, log.
   Hanya berkas yang berubah yang dikirim; berkas yang dibuat di server (`.env`, log, cache) tidak dihapus.
4. **Verifikasi:** `https://huhuhahamahjonghouse.com/up` harus 200 dan `/build.txt` harus sama dengan hash commit.
5. **Ringkasan** run menyebut bila `composer.lock` atau migration berubah sejak build yang ada di server, artinya ada
   langkah di Terminal cPanel (lihat "Rilis berikutnya").

`vendor/` tidak diunggah lewat FTP karena ribuan berkas terlalu lambat. Composer dipasang dan dijalankan di server.

## Pengaturan sekali jalan (dipandu bersama pemilik)

Pemilik yang mengklik di cPanel. Rahasia (password database, kunci aplikasi, password FTP) tidak pernah ditulis di
chat atau di berkas yang di-commit.

1. **Setup Node.js App** → `huhuhahamahjonghouse.com` → Stop App → **Destroy**. (Aplikasi lama berbasis Node.js.)
2. **File Manager:** hapus `~/huhuhaha-app` dan `~/huhuhaha-data`. Mulai dari kosong.
3. **MultiPHP Manager:** domain → **PHP 8.4**. MultiPHP INI Editor: `display_errors=Off`, `expose_php=Off`.
   Ekstensi: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd`, `zip`, `curl`, `intl`, `bcmath`.
   Terminal CLI juga harus PHP 8.4 (`php -v`).
4. **MySQL Databases:** buat database `howy8856_huhuhaha` dan satu user khusus dengan password kuat, hak penuh hanya
   ke database itu.
5. **Domains:** Document Root `huhuhahamahjonghouse.com` diarahkan ke `huhuhaha/public`. Folder kode `~/huhuhaha`
   berada di luar `public_html`, jadi `.env` dan kode tidak bisa dibuka lewat web.
6. **FTP Accounts:** buat akun dengan direktori `huhuhaha` (folder kode itu).
7. **SSL/TLS Status:** AutoSSL aktif untuk domain dan `www`. `.htaccess` mengalihkan http ke https.
8. **GitHub:** repo → Settings → Environments → `production`. Isi secret `FTP_SERVER`, `FTP_USERNAME`,
   `FTP_PASSWORD` (di sini, bukan di chat). Tanpa reviewer wajib.
9. **Buat `~/huhuhaha/.env`** lewat File Manager (templat di bawah). Tidak ada deploy yang mengunggah atau menghapusnya.
10. **Deploy pertama:** Actions → **Deploy** → Run workflow. Langkah verifikasi **gagal pada run pertama**, itu wajar
    karena `vendor/` dan database belum ada.
11. **Terminal cPanel**, satu baris per kali (Terminal memotong tempelan banyak baris). Rumahweb menonaktifkan
    `proc_open`, jadi Composer dijalankan dengan `--no-scripts` lalu paket ditemukan manual:
    ```bash
    mkdir -p ~/bin && cd ~/bin && php -r "copy('https://getcomposer.org/installer','composer-setup.php');" && php composer-setup.php --quiet --filename=composer && rm composer-setup.php
    cd ~/huhuhaha && php ~/bin/composer install --no-dev --optimize-autoloader --no-interaction --no-scripts && php artisan package:discover --ansi
    cd ~/huhuhaha && php artisan migrate --force && php artisan db:seed --force
    cd ~/huhuhaha && php artisan config:cache && php artisan route:cache
    ```
    `php artisan about` selalu gagal di Rumahweb (butuh `proc_open`). Periksa dengan `php artisan --version` dan
    `curl -s https://huhuhahamahjonghouse.com/up`.
12. **Run workflow lagi.** Verifikasi harus lolos.
13. **Pemilik segera membuka `/pos` dan membuat akun pemilik** dengan `OWNER_SETUP_KEY` dari `.env` (layar setup
    muncul selama belum ada staf; setelah ada pemilik, jalur itu tertutup). Jangan biarkan situs hidup tanpa akun pemilik.
14. Setelah itu agen boleh menjalankan ZAP baseline (pasif) ke domain produksi atas persetujuan pemilik.

## `.env` di server

Buat kunci di lokal: `php artisan key:generate --show` (satu kunci khusus produksi; jangan dipakai ulang dari lokal). **Simpan salinan `APP_KEY` di tempat aman dan jangan diganti setelah ada akun:** PIN staf dan member di-HMAC dengan kunci ini, jadi kunci baru membuat semua PIN tidak cocok.

```dotenv
APP_NAME="Huhu Haha Mahjong House"
APP_ENV=production
APP_KEY=base64:...
APP_DEBUG=false
APP_URL=https://huhuhahamahjonghouse.com
LOG_LEVEL=warning

DB_CONNECTION=mysql
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=howy8856_huhuhaha
DB_USERNAME=...
DB_PASSWORD=...

# Kunci setup pemilik: dimintai sekali di layar setup /pos. Isi acak panjang, simpan di pengelola password.
OWNER_SETUP_KEY=...

# Sesi dan cookie. SPA dan API satu domain, jadi tidak perlu CORS.
SESSION_DRIVER=database
SESSION_SECURE_COOKIE=true
SESSION_DOMAIN=null
SANCTUM_STATEFUL_DOMAINS=huhuhahamahjonghouse.com,www.huhuhahamahjonghouse.com

CACHE_STORE=database
QUEUE_CONNECTION=sync
```

Wajib produksi: `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`. Dengan `APP_ENV=production`,
dokumentasi API (`/docs/api`) tertutup (403) dan `composer install --no-dev` tidak memasang paket pengembangan
(Laravel Boost, Scramble).

## Rilis berikutnya

1. Ubah kode, push, tunggu **CI hijau**.
2. Actions → **Deploy** → Run workflow pada commit itu.
3. Baca ringkasan run:
   - **composer.lock berubah** → Terminal: `cd ~/huhuhaha && php ~/bin/composer install --no-dev --optimize-autoloader --no-interaction --no-scripts && php artisan package:discover --ansi`
   - **ada migration baru** → `cd ~/huhuhaha && php artisan migrate --force`
4. Setelah setiap deploy atau perubahan `.env`: `cd ~/huhuhaha && php artisan config:cache && php artisan route:cache`.
   Cache menyimpan jalur absolut, tabel rute commit itu, dan nilai `.env` saat dibuat, jadi cache lama bisa membuat
   rute baru tidak dikenal. Kalau perintah gagal: `php artisan optimize:clear` (aplikasi tetap jalan tanpa cache).

Urutan aman bila ada migration yang mengubah tabel: deploy kode dulu (verifikasi bisa gagal sebentar), lalu migrate,
lalu cache. Migration di aplikasi ini hanya menambah; periksa dulu isinya sebelum dijalankan di produksi.

**Rollback kode:** jalankan workflow pada commit sebelumnya yang baik (Run workflow → "Use workflow from" cabang atau
tag pada commit itu). Deploy tidak mengubah database. Migration yang sudah jalan tidak dibatalkan otomatis.

**Cadangan database:** cPanel → Backup atau phpMyAdmin → Export sebelum migration yang menyentuh tabel berisi data
(dompet, tagihan, keuangan).

## Masalah umum

- **Langkah FTP kena timeout (curl 28):** firewall Rumahweb kadang memblokir IP runner GitHub. Jalankan ulang
  workflow (runner baru, IP baru). Kalau terus terjadi, minta Rumahweb membuka blokir, atau unggah isi `api/` manual
  lewat File Manager (zip) setelah menyalin build Nuxt ke `api/public`.
- **Verifikasi: `/up` = 500:** biasanya `.env` hilang atau salah (`APP_KEY`, kredensial DB), `vendor/` belum
  dipasang, atau PHP di bawah 8.4 (`vendor/composer/platform_check.php` menyebutkannya di log).
- **Halaman putih atau 404 untuk jalur SPA (`/pos`, `/kartu`):** `public/app.html` tidak ada (deploy gagal di tengah)
  atau `.htaccess` tidak terbaca (pastikan `AllowOverride All`, default cPanel sudah begitu).
- **Login staf berhasil tapi langsung keluar:** `SANCTUM_STATEFUL_DOMAINS` tidak memuat domain yang dibuka di
  browser, atau `SESSION_SECURE_COOKIE=true` padahal situs dibuka lewat http.
- **Setelah ubah `.env` tidak berpengaruh:** jalankan `php artisan config:cache` lagi.
- **Log:** `~/huhuhaha/storage/logs/laravel.log` (tidak diunggah dan tidak dihapus oleh deploy).

## Verifikasi pasca-deploy yang tidak diotomatiskan

Workflow hanya memeriksa `/up` dan `build.txt`. Setelah deploy pertama, pemilik membuka sendiri: masuk sebagai pemilik,
buka meja, buat pesanan uji dari HP, dan tutup hari. Header keamanan bisa dicek di tab Network browser
(`Content-Security-Policy`, `Strict-Transport-Security`).
