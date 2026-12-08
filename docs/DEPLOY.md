# Deploy ke huhuhahamahjonghouse.com

Satu domain, satu aplikasi: Laravel (API) menyajikan juga build Nuxt (SPA) dari `public/`. Hosting: cPanel Rumahweb
(Apache + PHP 8.4 + MariaDB). Deploy **selalu manual**: GitHub Actions → **Deploy** → Run workflow. Tidak ada deploy
otomatis saat push. Agen (Claude) tidak menyentuh server; langkah di cPanel dikerjakan pemilik.

## Rilis manual dari GitHub

1. Push perubahan dan tunggu CI hijau. Buka Actions ? **Deploy** ? **Run workflow**, lalu pilih branch rilis.
2. Unduh artifact `deploy-<commit>` dari run yang selesai. Buka ZIP artifact di komputer, lalu unggah ZIP
   `deploy-<commit>.zip` yang ada di dalamnya ke Home akun cPanel.
3. Di Terminal cPanel, jalankan perintah berikut satu per satu. Ganti `SHA_LENGKAP` dengan hash pada nama ZIP.

   ```bash
   SHA=SHA_LENGKAP
   APP="$HOME/huhuhahamahjong"
   WEB="$HOME/public_html/huhuhahamahjong/public"
   STAGE="$(mktemp -d "$HOME/huhuhaha-release.XXXXXXXX")"
   unzip -q "$HOME/deploy-$SHA.zip" -d "$STAGE"
   test -f "$APP/.env" && test -f "$WEB/index.php" && test "$(cat "$STAGE/public/build.txt")" = "$SHA"
   ```

   Lanjutkan hanya jika perintah terakhir berhasil. Gunakan `echo $?` tepat sesudahnya untuk mengecek status
   (`0` berarti berhasil). Perintah berikut mempertahankan `.env`, dependensi yang terpasang, file runtime,
   dan `index.php` khusus hosting.

   ```bash
   cp -R "$STAGE/." "$APP/"
   cd "$APP"
   php ~/bin/composer install --no-dev --optimize-autoloader --no-interaction --no-scripts && php artisan package:discover --ansi
   php artisan migrate --force
   php artisan config:cache && php artisan route:cache
   find "$STAGE/public" -type d -exec chmod 0755 {} +
   find "$STAGE/public" -type f -exec chmod 0644 {} +
   find "$STAGE/public" -mindepth 1 -maxdepth 1 ! -name index.php ! -name build.txt -exec cp -R {} "$WEB/" \;
   chmod 0644 "$WEB/.htaccess"
   install -m 0644 "$STAGE/public/build.txt" "$WEB/build.txt"
   ```

   Verifikasi `/up` dan `/pos` melalui HTTPS. Isi `/build.txt` harus sama dengan hash paket.
   Pemasangan ini mengandalkan Composer yang sudah tersedia di `~/bin/composer` dan PHP 8.4 di Terminal.
   Untuk database produksi baru, buat `APP_KEY` sekali sebelum migrasi dan jalankan `php artisan db:seed --force`
   setelah migrasi pertama. Pada rilis berikutnya gunakan kembali `APP_KEY` yang sudah terpasang.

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

## Rollback dan cadangan

Untuk rollback kode, siapkan paket dari commit sebelumnya yang lolos CI dan ulangi pemasangan kode serta aset.
Migrasi database tidak dibatalkan otomatis. Gunakan cPanel Backup atau phpMyAdmin Export untuk membuat
cadangan sebelum migrasi yang mengubah data produksi.

## Verifikasi pasca-deploy yang tidak diotomatiskan

Pemilik memeriksa `/up` dan `build.txt` setelah pemasangan. Setelah deploy pertama, pemilik membuka sendiri: masuk sebagai pemilik,
buka meja, buat pesanan uji dari HP, dan tutup hari. Header keamanan bisa dicek di tab Network browser
(`Content-Security-Policy`, `Strict-Transport-Security`).
