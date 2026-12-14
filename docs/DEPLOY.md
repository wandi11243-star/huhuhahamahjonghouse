# Deploy ke huhuhahamahjonghouse.com

Satu domain, satu aplikasi: Laravel (API) menyajikan juga build Nuxt (SPA) dari `public/`. Hosting: cPanel Rumahweb
(Apache + PHP 8.4 + MariaDB). Deploy **selalu manual**: GitHub Actions → **Deploy** → Run workflow. Tidak ada deploy
otomatis saat push. Agen (Claude) tidak menyentuh server; langkah di cPanel dikerjakan pemilik.

## Rilis manual dari GitHub

1. Push perubahan dan tunggu CI hijau.
2. Buka **Actions ? Deploy ? Run workflow**, pilih branch rilis, dan biarkan opsi `cek_ssh` kosong.
3. Workflow membangun Nuxt, mengirim rilis melalui SSH, memasang dependensi, menjalankan migrasi,
   memperbarui cache Laravel, lalu memverifikasi `/up`, `/pos`, dan hash di `/build.txt`.

Akun SSH digunakan dengan environment `production` dan secret `SSH_PRIVATE_KEY`, `SSH_PASSPHRASE`,
dan `SSH_KNOWN_HOSTS`. Centang `cek_ssh` untuk menguji koneksi tanpa memasang rilis.

Kode Laravel berada di `~/huhuhahamahjong`. Aset publik berada di
`~/public_html/huhuhahamahjong/public`. Workflow mempertahankan `.env` dan `index.php` khusus hosting.
Server harus sudah memiliki PHP 8.4 dan `~/bin/composer`. Cadangkan database sebelum merilis migrasi
yang mengubah data produksi.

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
# SESSION_LIFETIME tidak perlu diisi: bawaannya 129600 menit (90 hari). Jangan diisi 120, login jadi habis tiap 2 jam.
SESSION_SECURE_COOKIE=true
SESSION_DOMAIN=null
SANCTUM_STATEFUL_DOMAINS=huhuhahamahjonghouse.com,www.huhuhahamahjonghouse.com

CACHE_STORE=database
QUEUE_CONNECTION=sync
```

Wajib produksi: `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`. Dengan `APP_ENV=production`,
dokumentasi API (`/docs/api`) tertutup (403) dan `composer install --no-dev` tidak memasang paket pengembangan
(Laravel Boost, Scramble).

## Rollback dan cadangan

Untuk rollback kode, jalankan workflow dari branch atau tag yang menunjuk ke commit sebelumnya dan sudah lolos CI.
Setiap deploy membuat cadangan database lebih dulu di `~/huhuhaha-backups/` (di luar folder web, 10 terakhir disimpan).
Bila cadangan gagal, deploy berhenti sebelum mengubah apa pun. Isinya data pribadi, jadi jangan dibagikan.
Migrasi database tidak dibatalkan otomatis. Untuk memulihkan, impor berkas `.sql.gz` lewat phpMyAdmin.

## Verifikasi pasca-deploy yang tidak diotomatiskan

Pemilik memeriksa `/up` dan `build.txt` setelah pemasangan. Setelah deploy pertama, pemilik membuka sendiri: masuk sebagai pemilik,
buka meja, buat pesanan uji dari HP, dan tutup hari. Header keamanan bisa dicek di tab Network browser
(`Content-Security-Policy`, `Strict-Transport-Security`).
