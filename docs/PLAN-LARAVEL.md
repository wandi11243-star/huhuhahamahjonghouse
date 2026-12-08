# Rencana: Huhu Haha versi baru (Laravel + Vue/Nuxt) + Security Testing

Dokumen kerja untuk agen pelaksana (Sonnet). Versi 2, 2026-12-06. Dasar: repo di commit `053d66d`.
Baca seluruhnya sebelum mulai. Kerjakan per fase, berurutan. Setiap fase selesai = semua tes hijau + commit.

---

## 0. Ringkasan dan keputusan

**Tujuan:** aplikasi Huhu Haha (sekarang React + server Hono/Node + SQLite) dibangun ulang dengan
**Laravel (API) + Nuxt/Vue (tampilan)**, jalan di **lokal dulu (Laragon + MySQL lokal)**, diuji keamanannya
dengan **SonarQube, OWASP ZAP, dan Trivy**, lalu di-push ke GitHub dan di-deploy manual ke cPanel Rumahweb.
Versi lama dan file HTML demo dihapus di akhir.

**Bukan tujuan:** menambah fitur atau mengubah aturan bisnis. Semua fitur dan aturan di README sekarang
harus tetap ada. Penyimpangan dicatat di `docs/DECISIONS.md` beserta alasannya, dan ditanyakan dulu.

### Jawaban pemilik (sudah final)
| # | Pertanyaan | Jawaban | Dampak |
|---|---|---|---|
| 1 | Data lama dibawa? | **Tidak, mulai dari kosong** | Tidak ada fase import. Akun pemilik dibuat ulang setelah deploy. |
| 2 | Terminal/SSH di cPanel? | **Ada** | Composer dan `php artisan migrate` dijalankan pemilik di cPanel Terminal. |
| 3 | Versi | **Terbaru dan paling aman** | Lihat A1. |
| 4 | SonarQube | **Gratis** | SonarQube Community Edition di lokal via Docker. |
| 5 | Lokal | **Database jalan di lokal dulu**, Laragon boleh dipakai | Lihat A4 dan Fase 1. |

### Keputusan arsitektur
| # | Keputusan | Alasan |
|---|---|---|
| A1 | **PHP 8.4**, **Laravel versi stabil terbaru** yang masih dapat security fix (cek di laravel.com/docs/releases saat mulai; pakai 13.x bila sudah rilis dan mendukung PHP 8.4, kalau belum 12.x). **Nuxt 4 + Nuxt UI 4 + Tailwind 4 + TypeScript**. Node 24 LTS untuk build. | Versi terbaru yang didukung hosting. Stack sama dengan laksamana-api / laksamana-office-vue milik pemilik, jadi familiar. |
| A2 | **Satu repo, dua folder:** `api/` (Laravel) dan `web/` (Nuxt). Saat build, hasil `nuxt generate` disalin ke `api/public/`. | Satu domain, satu document root, satu deploy. |
| A3 | **Satu domain (same-origin):** `huhuhahamahjonghouse.com/api/v1/*` ke Laravel, path lain ke SPA Nuxt (`index.html`). | Tanpa CORS. Cookie bisa httpOnly. Permukaan serangan lebih kecil. |
| A4 | **Database MySQL.** Lokal: **MySQL 8.4 dari Laragon** (database `huhuhaha`). Produksi: MySQL/MariaDB bawaan cPanel Rumahweb (MariaDB 10.11 di server laksamana). CI menguji di **MariaDB 10.11** supaya beda versi ketahuan sebelum deploy. | Laragon sudah terpasang di laptop pemilik (`C:\laragon`: PHP 8.3/8.4, MySQL 8.4, Composer, Node). |
| A5 | **Auth: Laravel Sanctum mode SPA (cookie session)** dengan dua guard, `staff` dan `member`. Cookie httpOnly + Secure + SameSite=Lax, CSRF aktif (`/sanctum/csrf-cookie`). | Lebih aman daripada token di localStorage. Mungkin karena same-origin (A3). |
| A6 | **API REST `/api/v1`** dengan amplop yang sama seperti laksamana-api: sukses `{ "data": ..., "meta": ... }`, gagal `{ "error": { "code", "message", "details" } }`. Pesan error tetap Bahasa Indonesia seperti versi lama. | Konsisten dengan sistem pemilik yang lain. |
| A7 | **Uang = integer rupiah** (`BIGINT`), tidak pernah float. Semua tulis-banyak-tabel dalam `DB::transaction()`, saldo/stok/tagihan dikunci `lockForUpdate()`. | Pembukuan double-entry harus selalu seimbang. |
| A8 | **Waktu:** kolom `TIMESTAMP`/`DATETIME` UTC di database, zona tampilan `Asia/Jakarta`. Hari usaha (cutoff 04.00, bisa diubah) dihitung di satu tempat: `App\Support\BusinessDay`. | Proyek baru, tidak perlu meniru epoch milidetik versi lama. |
| A9 | **PIN** 6 digit, `Hash::make` (argon2id; bcrypt bila argon tidak tersedia di hosting), dengan rate limit per IP + per akun dan kunci sementara setelah gagal berulang. | |
| A10 | **Tampilan:** identitas Huhu Haha dipertahankan (hijau `#0F6E36`/`#084A23`, font Baloo 2 + Plus Jakarta Sans, logo, gambar ubin). Struktur layar dan urutan menu mengikuti aplikasi sekarang (lihat demo `huhuhaha-web.html`/`huhuhaha-mobile.html` dan `src/pages/*`). Komponen pakai Nuxt UI. | Pemilik minta "seperti office vue" untuk sistemnya, bukan mengganti merek. |

---

## 1. Spesifikasi: kode lama sebagai acuan

Selama pengerjaan, kode lama dipindah ke `legacy/` dan **hanya dibaca** sebagai spesifikasi.

| Acuan lama | Isi | Tujuan baru |
|---|---|---|
| `server/core.js`, `lib.js`, `crypto.js` | Error, settings, audit, session, peran, PIN, hari usaha, nomor HP, musim | `api/app/Support/*`, middleware, `SettingsService`, `AuditLogger` |
| `server/pricing.js` | Tarif meja, paket, happy hour, libur | `api/app/Modules/Pricing` |
| `server/wallet.js` | Saldo deposit | `api/app/Modules/Wallet` |
| `server/finance.js` | Jurnal double-entry, laporan, tutup hari | `api/app/Modules/Finance` |
| `server/pos.js` | Meja, tagihan, bayar campur, menu/stok, member, voucher, tetangga | `api/app/Modules/Pos` (+ `Member`, `Loyalty`, `Partner`) |
| `server/game.js` | Game, hand, skor, ranking, musim, cek kecurangan | `api/app/Modules/Game` |
| `server/ops.js` | Shift, absen, reservasi + DP, antrian, panggilan meja, acara | `api/app/Modules/Ops` |
| `shared/mahjong.js` | Skor Poin 108 PB ORAMA, Chicken Hand, Skor bebas | PHP `api/app/Modules/Game/Mahjong` (penentu skor) **dan** TS `web/app/utils/mahjong.ts` (pratinjau di HP) |
| `migrations/0001_init.sql` | 47 tabel + data awal | Migration + seeder Laravel |
| `src/pages/**` (34 layar) | Layar pemain, POS, TV | `web/app/pages/**` |
| `tests/*.mjs` | Skenario keuangan, v4, keamanan, e2e, 20 tangan resmi | Diterjemahkan ke Pest + Playwright |

149 endpoint lama: `grep -ohE "\b[a-z]+\.(get|post|put|patch|delete)\('/[^']*'" legacy/server/*.js`.
Buat `docs/ENDPOINTS.md`: tabel endpoint lama → endpoint v1 baru → status (belum/selesai/dites).

**Aturan bisnis yang tidak boleh hilang** (lengkapnya di README lama, bagian Uang, Loyalty, Aturan skor, Batas yang disengaja):
- Setiap transaksi uang langsung membuat jurnal double-entry yang seimbang, atomik.
- Deposit = utang ke member, bonus top-up = biaya promosi. Tidak bisa ditransfer antar member. Bayar pakai deposit wajib PIN pemilik saldo. Pencairan hanya oleh pemilik usaha.
- Makanan tetangga = utang ke tetangga; pendapatan hanya komisi.
- Data permainan tidak punya kolom uang. Hadiah berupa uang/voucher/saldo dari skor ditolak server.
- Server selalu menghitung ulang skor dari ubin/kombinasi; angka dari klien diabaikan. Hand besar ditahan sampai staf setuju. Pemain hanya bisa batalkan hand miliknya ≤ 10 menit.
- Hari yang sudah ditutup terkunci; buka kembali hanya pemilik, tercatat di audit log.
- Peran pemilik, kasir, staf lantai, supervisor dengan batasan yang sama seperti sekarang.
- Orang pertama yang membuka `/pos` menjadi pemilik. Setelah itu endpoint setup tertutup permanen.

---

## 2. Struktur target

```
api/                                  Laravel
  app/Support/                        BusinessDay, Phone, Season, Money, ApiResponse, DomainException
  app/Auth/                           guard staff & member, middleware peran
  app/Modules/<Nama>/                 Pricing, Wallet, Finance, Pos, Member, Loyalty, Partner, Game, Ops, Venue
    Services/                         SEMUA aturan bisnis (bisa dites tanpa HTTP)
    Models/                           Eloquent, $fillable eksplisit, $casts
    Http/Controllers/  Http/Requests/  Http/Resources/
    routes/v1.php                     dimuat otomatis di bawah /api/v1
  database/migrations, database/seeders
  tests/Unit, tests/Feature/<Nama>    Pest
  tests/fixtures/mahjong/*.json       kasus skor, dipakai PHP dan TS
web/                                  Nuxt 4 (ssr: false, nuxt generate, PWA)
  app/pages/{index,kartu,ranking,acara,aturan,tv}.vue, m/[kode].vue, k/[kode].vue, p/[nama].vue, pos/**
  app/composables/useApi.ts           fetch + CSRF + amplop v1 + pesan error
  app/composables/use<Modul>.ts
  app/utils/mahjong.ts
  tests/e2e/                          Playwright
tools/security/                       skrip scan + konfigurasi (sonar, zap, trivy)
compose.security.yaml                 SonarQube + Postgres (hanya untuk scan)
.github/workflows/{ci.yml, security.yml, deploy.yml}
docs/{PLAN-LARAVEL.md, ENDPOINTS.md, DECISIONS.md, SECURITY.md, DEPLOY.md}
```

Konvensi: controller tipis (validasi → service → resource). `declare(strict_types=1)`. Pint preset
`laravel`. Larastan level ≥ 8. ESLint + `vue-tsc` bersih. Komentar kode Bahasa Inggris boleh; teks untuk
pengguna Bahasa Indonesia.

---

## 3. Fase pengerjaan

Branch `rebuild-laravel`. Jangan merge ke `main` sebelum Fase 9 hijau dan pemilik setuju.

### Fase 1: Lingkungan lokal (Laragon)
1. Pindahkan semua kode lama ke `legacy/` (tetap bisa dibaca).
2. Pakai Laragon: PHP `C:\laragon\bin\php\php-8.4.*`, MySQL `C:\laragon\bin\mysql\mysql-8.4.3-winx64`,
   Composer `C:\laragon\bin\composer`, Node dari Laragon atau sistem. Tulis `scripts/env.ps1` yang menaruh
   ketiganya di PATH untuk sesi PowerShell.
3. Pastikan MySQL Laragon jalan (Laragon → Start All, atau `mysqld` langsung). Buat database `huhuhaha` dan
   `huhuhaha_test` (user `root` tanpa password, hanya lokal).
4. `composer create-project laravel/laravel api`, pasang Sanctum, Pest, Larastan, Pint, dan generator OpenAPI
   (`dedoc/scramble`). `api/.env` dari `.env.example` dengan DB lokal.
5. `npx nuxi init web` dengan Nuxt UI 4, ESLint, TypeScript, `@vite-pwa/nuxt`. Dev server Nuxt (port 3000)
   mem-proxy `/api` dan `/sanctum` ke `php artisan serve` (port 8000) supaya tetap same-origin.
6. `scripts/dev.ps1`: jalankan MySQL (bila belum), `php artisan serve`, `npm run dev` sekaligus.
7. **Selesai bila:** http://localhost:3000 menampilkan halaman Nuxt yang memanggil `/api/v1/health` dan
   menampilkan status database "terhubung".

### Fase 2: Skema database
1. Rancang ulang 47 tabel lama ke migration Laravel (nama tabel boleh dirapikan, mis. `tables_` → `venue_tables`;
   catat di DECISIONS). Uang `bigInteger`, waktu `timestamp`, FK + index + unique sesuai skema lama.
2. Seeder data awal (pengaturan venue, akun buku besar, jenis meja contoh, menu contoh), idempotent.
3. Model Eloquent per tabel.
4. **Selesai bila:** `php artisan migrate:fresh --seed` sukses di MySQL 8.4 lokal **dan** di MariaDB 10.11
   (CI), dan tes skema lolos.

### Fase 3: Fondasi
1. `ApiResponse` + handler exception: amplop A6, 404/405/422/429/500 dalam format sama, tanpa stack trace
   bila `APP_DEBUG=false`. Pelanggaran unique → 409 "Data ini sudah dipakai."
2. `BusinessDay`, `Phone`, `Season`, `SettingsService` (cache), `AuditLogger`.
3. Auth Sanctum SPA: guard `staff` (16 jam) dan `member` (90 hari), login HP+PIN, login tag NFC + PIN, logout,
   `me`. Setup pemilik pertama. Middleware peran + Gate/Policy per modul.
4. Rate limit: login, PIN, daftar member, pesanan tamu dari HP.
5. `web/app/composables/useApi.ts`: ambil cookie CSRF sekali, kirim `X-XSRF-TOKEN`, bongkar amplop, lempar
   error dengan pesan dari server.
6. **Selesai bila:** Pest untuk auth, peran, rate limit, CSRF, format error lolos.

### Fase 4: Logika murni
1. Fixture JSON dari semua kasus di `legacy/tests/mahjong.test.mjs` (20 tangan resmi) + kasus tambahan dari
   `legacy/shared/mahjong.js`. Port ke PHP dan TS. **Kedua implementasi lolos fixture yang sama.**
2. Pricing (tarif hari kerja/akhir pekan/libur, paket, happy hour, blok tagihan, toleransi) dengan dataset Pest.
3. **Selesai bila:** semua fixture lolos di PHP (Pest) dan TS (Vitest).

### Fase 5: Keuangan dan dompet
1. `JournalService` (debit = kredit, tolak bila tidak seimbang), daftar akun dari seeder.
2. `WalletService`: top-up + bonus, pakai, refund (pemilik), batas saldo, tanpa transfer.
3. Laporan laba rugi, neraca, arus kas; tutup hari (hitung laci per pecahan, cocokkan QRIS, selisih kas, kunci,
   buka kembali oleh pemilik + audit).
4. **Selesai bila:** skenario `legacy/tests/finance.mjs` diterjemahkan ke Pest dan lolos, termasuk
   "total deposit di buku = jumlah saldo semua member".

### Fase 6: POS, member, loyalty, game, operasional (API)
Urutan: members → meja & sesi → tagihan & pembayaran campur → produk, kategori, stok, belanja → tetangga →
loyalty (poin, tier, voucher, paket jam) → game & hand & skor → ranking & musim → shift & absen →
reservasi + DP & antrian → panggilan meja & pesanan tamu → acara/turnamen → publik (venue, ranking, profil).
Tiap endpoint: FormRequest, service, resource, Pest feature test (sukses + ditolak karena peran + validasi).
**Selesai bila:** skenario `legacy/tests/v4.mjs` dan `legacy/tests/security.mjs` versi Pest lolos, dan
`docs/ENDPOINTS.md` semua "dites".

### Fase 7: Tampilan Nuxt
Bangun ulang layar dari `legacy/src/pages` dengan urutan bagian, isi kartu, dan letak tombol yang sama:
1. Pemain (HP): beranda/profil, masuk & daftar, kartu member, ranking, acara, aturan, gantungan NFC.
2. Meja (`/m/[kode]`): duduk, catat hand (ketuk ubin / pilih kombinasi), kong, penalti, pesan menu, tagihan, panggil staf.
3. POS (`/pos/**`): kelompok Tiap hari, Uang & laporan, Atur venue (lihat README lama).
4. TV (`/tv`).
5. Cetak struk 58/80 mm via dialog browser, QR meja, tulis NFC (Web NFC di Chrome Android).
**Selesai bila:** `npm run lint`, `npm run typecheck`, `nuxt generate` bersih; Playwright e2e meniru
`legacy/tests/e2e.mjs` lolos terhadap lokal.

### Fase 8: Gabung build
1. `scripts/build.ps1` dan langkah CI: `nuxt generate` → salin `web/.output/public/*` ke `api/public/`
   (jangan timpa `index.php`).
2. `api/public/.htaccess`: file yang ada → sajikan; `/api/*`, `/sanctum/*`, `/up` → `index.php`;
   selain itu → `index.html`. Paksa HTTPS.
3. **Selesai bila:** dengan `php artisan serve` saja (tanpa Nuxt dev), semua layar dan API jalan di port 8000.

### Fase 9: Pengamanan dan security testing
Lihat bagian 4. **Selesai bila:** semua gerbang lolos dan `docs/SECURITY.md` terisi.

### Fase 10: CI/CD dan deploy (bersama pemilik)
Lihat bagian 5 dan 6.

### Fase 11: Bersih-bersih
Hapus `legacy/`, file demo HTML, `wrangler.toml`, `functions/`, workflow lama, skrip Node lama.
Tulis ulang README (jalan lokal, tes, security scan, deploy).

---

## 4. Keamanan

### 4.1 Pengerasan (acuan OWASP ASVS Level 2)
- Header via middleware: CSP ketat (`script-src 'self'`; izinkan Google Fonts atau, lebih baik, self-host
  fontnya), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy`, `frame-ancestors 'none'`. Header yang sama untuk file statis lewat `.htaccess`.
- Session: `SESSION_SECURE_COOKIE=true`, httpOnly, SameSite=Lax, regenerasi saat login, invalidasi saat logout
  dan saat PIN diganti.
- Otorisasi di server untuk setiap endpoint. Tes IDOR wajib: member A tidak bisa baca/ubah data member B;
  kasir tidak bisa buka laporan pemilik; pemain di meja X tidak bisa catat hand di meja Y.
- Validasi semua input (FormRequest), `$fillable` eksplisit, tanpa SQL mentah dengan input user.
- Upload (QRIS, logo): validasi MIME + ukuran + dimensi, simpan di `storage/app/public`, nama acak.
- `APP_DEBUG=false`, `.env` di luar `public/`, log tanpa PIN/token/cookie.
- `composer audit` dan `npm audit --omit=dev` bersih; dependensi dikunci.

### 4.2 SonarQube Community (gratis, lokal)
- `docker compose -f compose.security.yaml up -d` → http://localhost:9000 (ganti password admin default saat pertama).
- `sonar-project.properties`: sumber `api/app`, `web/app`; tes `api/tests`, `web/tests`; coverage PHP
  (Pest `--coverage-clover`) dan TS (Vitest lcov).
- Scan: `docker run --rm --network host -e SONAR_HOST_URL=http://localhost:9000 -e SONAR_TOKEN -v "${PWD}:/usr/src" sonarsource/sonar-scanner-cli`.
- **Gerbang:** Quality Gate lolos; 0 Bug, 0 Vulnerability; 100% Security Hotspot direview (alasan dicatat);
  duplikasi < 3%; coverage `api/app/Modules` ≥ 80%.

### 4.3 OWASP ZAP
- Target: build gabungan (Fase 8) di lokal yang sudah di-seed, `http://host.docker.internal:8000`.
- Baseline pasif: `zap-baseline.py -t <url> -c tools/security/zap-rules.tsv -r zap-baseline.html`.
- API scan aktif dari OpenAPI (Scramble): `zap-api-scan.py -t <url>/docs/api.json -f openapi -r zap-api.html`.
- Terautentikasi: skrip seed membuat akun pemilik, kasir, dan member uji; scan diulang per peran dengan
  cookie session masing-masing.
- Image `ghcr.io/zaproxy/zaproxy:stable`. Laporan ke `security-reports/` (di `.gitignore`).
- **Gerbang:** 0 High, 0 Medium. Pengecualian hanya di `zap-rules.tsv` dengan alasan di `docs/SECURITY.md`.

### 4.4 Trivy
- `docker run --rm -v "${PWD}:/src" aquasec/trivy:latest fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL /src`
  (membaca `composer.lock`, `package-lock.json`, workflow GitHub, compose).
- `.trivyignore` hanya dengan alasan + tanggal kedaluwarsa.
- **Gerbang:** 0 CRITICAL/HIGH yang sudah ada perbaikannya, 0 secret, 0 misconfig HIGH.

### 4.5 Satu perintah
`scripts/security.ps1`: Pint, Larastan, Pest + coverage, ESLint, typecheck, Vitest, composer/npm audit,
Trivy, SonarQube, ZAP baseline + API. Ringkasan ke `security-reports/summary.md`. Exit gagal bila satu gerbang gagal.

---

## 5. GitHub Actions

| Workflow | Pemicu | Isi |
|---|---|---|
| `ci.yml` | push & pull request | API: Pint `--test`, Larastan, Pest pada **MariaDB 10.11** (service) + coverage, composer audit. Web: lint, typecheck, Vitest, `nuxt generate`, npm audit. Trivy fs. |
| `security.yml` | manual + mingguan | Build gabungan, jalankan dengan MariaDB service, seed, ZAP baseline + API scan, Trivy. Laporan sebagai artifact. |
| `deploy.yml` | **manual saja** (`workflow_dispatch`) | Cek CI commit itu hijau → `nuxt generate` + salin ke `api/public` → tulis `public/build.txt` (hash commit) → upload `api/` lewat FTP (tanpa `vendor/`, `.env`, `tests/`, `storage/logs`; 3x percobaan) → verifikasi `https://huhuhahamahjonghouse.com/up` = 200 dan `build.txt` = commit. Ringkasan run menyebut bila `composer.lock` atau migration berubah. |

Pola deploy mengikuti `laksamana-api/docs/deploy.md` yang sudah terbukti di Rumahweb: `vendor/` tidak
di-upload lewat FTP (terlalu banyak file), Composer dan migrate dijalankan di server lewat cPanel Terminal.
Secret yang sudah ada: `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`.

---

## 6. Reset cPanel dan deploy pertama (Fase 10, dipandu bersama pemilik)

Pemilik yang mengklik di cPanel; agen memandu dan tidak menyentuh server sendiri.
1. **Setup Node.js App** → `huhuhahamahjonghouse.com` → Stop App → **Destroy**.
2. File Manager: hapus `~/huhuhaha-app` dan `~/huhuhaha-data` (mulai dari kosong).
3. **MultiPHP Manager:** domain → **PHP 8.4**. INI: `display_errors=Off`, `expose_php=Off`.
   Ekstensi: pdo_mysql, mbstring, openssl, fileinfo, gd, zip, curl, intl, bcmath.
4. **MySQL Databases:** database `howy8856_huhuhaha` + user khusus berpassword kuat, hak penuh hanya ke database
   itu. Kredensial lewat kotak rahasia, tidak lewat chat.
5. **Domains:** Document Root `huhuhahamahjonghouse.com` → `huhuhaha/public` (kode di `~/huhuhaha`, di luar `public_html`).
6. **FTP Accounts:** direktori `deploy@howandichandra.com` → `huhuhaha`.
7. **SSL/TLS Status:** AutoSSL aktif untuk domain + `www`.
8. Buat `~/huhuhaha/.env` lewat File Manager (APP_ENV=production, APP_DEBUG=false, APP_URL, APP_KEY dari
   `php artisan key:generate --show` di lokal, DB_*, SESSION_SECURE_COOKIE=true, SESSION_DOMAIN,
   SANCTUM_STATEFUL_DOMAINS=huhuhahamahjonghouse.com).
9. GitHub → Actions → **deploy** → Run workflow (verifikasi gagal dulu, wajar).
10. cPanel **Terminal**, satu baris per kali (Rumahweb menonaktifkan `proc_open`, jadi `--no-scripts`):
    - pasang Composer di `~/bin` (sekali saja, lihat laksamana-api/docs/deploy.md langkah 9)
    - `cd ~/huhuhaha && php ~/bin/composer install --no-dev --optimize-autoloader --no-interaction --no-scripts && php artisan package:discover --ansi`
    - `php artisan migrate --force && php artisan db:seed --force`
    - `php artisan config:cache && php artisan route:cache`
11. Run workflow lagi → verifikasi harus lolos.
12. Pemilik segera membuka `/pos` dan membuat akun pemilik. Agen menjalankan ZAP baseline (pasif) ke domain produksi.

---

## 7. Definisi selesai
- [x] Semua fitur di README lama ada dan semua 149 endpoint terpetakan di `docs/ENDPOINTS.md`. **Belum** ada penanda "dites" per endpoint: akses semua rute diuji `AccessControlTest`, perilakunya oleh tes fitur dan e2e yang mencakup alur utama. Beberapa layar hanya lolos lint/typecheck, belum dibuka di browser (`docs/SECURITY.md`).
- [x] Pest, Vitest, Playwright lolos; coverage `api/app/Modules` ≥ 80%; Pint, Larastan, ESLint, typecheck bersih.
- [x] SonarQube Quality Gate lolos, ZAP 0 High/Medium, Trivy 0 High/Critical yang bisa diperbaiki. (Larastan level 6, bukan 8: lihat `docs/DECISIONS.md`.)
- [x] Jalan di lokal dengan Laragon + `scripts/dev.ps1`.
- [ ] Deploy manual ke `huhuhahamahjonghouse.com` sukses, HTTPS aktif, akun pemilik dibuat.
- [x] Kode lama + file demo HTML dihapus, README dan `docs/DEPLOY.md` ditulis ulang.

## 8. Aturan kerja untuk agen pelaksana
- Commit kecil per langkah, tes hijau sebelum commit. Laporan per fase: selesai apa, angka hasil tes, hambatan.
- Jangan ubah aturan bisnis. Kalau kode lama tampak salah, catat di `docs/DECISIONS.md` dan tanyakan.
- Jangan pernah menulis password/token ke file yang di-commit atau ke chat.
- Jangan menyentuh cPanel, DNS, database produksi, atau menjalankan deploy tanpa persetujuan pemilik di langkah itu.
- Repo `laksamana-api` dan `laksamana-office-vue` hanya **dibaca** sebagai contoh pola. Jangan diubah.
