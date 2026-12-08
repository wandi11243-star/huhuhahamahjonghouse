# Keamanan

Dokumen ini mencatat apa yang dilindungi, alat yang dipakai, hasil terakhir yang **benar-benar dijalankan**, dan
pengecualian beserta alasannya. Acuan: OWASP ASVS Level 2 (rencana bagian 4).

## Menjalankan semua gerbang

```powershell
.\scripts\security.ps1                 # semua: Pint, Larastan, Pest+coverage (MariaDB), ESLint, typecheck, Vitest,
                                       # composer/npm audit, Trivy, e2e (build gabungan lewat Apache), SonarQube, ZAP
.\scripts\security.ps1 -Quick          # tanpa e2e, SonarQube, ZAP (cepat, sebelum commit)
.\scripts\security.ps1 -SkipSonar -SkipZap
```

Ringkasan ke `security-reports/summary.md` (folder ini di-gitignore). Prasyarat: Docker Desktop, Laragon (MySQL, Apache).
Di GitHub: `ci.yml` (setiap push: gerbang kode, tes, audit, Trivy HIGH/CRITICAL, e2e) dan `security.yml`
(manual dan mingguan: ZAP baseline + API scan aktif terhadap Apache sungguhan, Trivy sampai MEDIUM).

| Gerbang | Alat | Syarat lulus |
| --- | --- | --- |
| Gaya kode | Laravel Pint | `--test` bersih |
| Analisis statis PHP | Larastan (level 6) | 0 error |
| Tes API | Pest di MariaDB 10.11 (versi hosting) | semua lolos; coverage `api/app/Modules` ≥ 80% |
| Web | ESLint, `nuxt typecheck`, Vitest | 0 error, semua lolos |
| Dependensi | `composer audit`, `npm audit --audit-level=high` | 0 temuan High ke atas |
| Pindai repo | Trivy (vuln, secret, misconfig) | 0 HIGH/CRITICAL |
| Uji browser | Playwright pada build gabungan (Apache + `.htaccess` + CSP ketat) | alur lolos, 0 error konsol/CSP |
| Kualitas | SonarQube Community | Quality Gate OK |
| Serangan dinamis | OWASP ZAP baseline + API scan (pemilik dan member) | 0 alert High/Medium di luar daftar IGNORE |

## Pengerasan yang ada di kode

**Autentikasi dan sesi.** Dua guard terpisah (staf dan member) dengan Sanctum mode SPA: cookie sesi `HttpOnly`,
`SameSite=Lax`, CSRF lewat `X-XSRF-TOKEN`, sesi di database. PIN di-hash, percobaan salah dibatasi (penguncian setelah beberapa kali salah; di atas itu ada rate limit per IP untuk login, pendaftaran, dan setup). PIN 6 angka di-HMAC dengan `APP_KEY` sebelum di-hash (pepper), jadi cadangan database saja tidak cukup untuk menebak PIN. Di produksi cookie wajib `Secure` (`SESSION_SECURE_COOKIE=true`).

**Otorisasi.** Peran (pemilik, kasir, lantai) ditegakkan di server lewat middleware, bukan hanya disembunyikan di
tampilan. Middleware autentikasi dan peran diurutkan **sebelum** route model binding (`bootstrap/app.php`), supaya
orang yang belum masuk selalu dapat 401/403 dan tidak bisa membedakan "ID ada" dari "ID tidak ada" lewat 404.
`tests/Feature/AccessControlTest.php` menguji matriks seluruh rute: tamu, staf tiap peran, member, serta isolasi data
antar member. Daftar endpoint publik (23 rute) ditulis eksplisit di tes itu; rute baru yang publik tanpa sengaja
membuat tes gagal. Tindakan sensitif (hapus tambahan, batal, edit hand, reset PIN member) butuh persetujuan
supervisor atau peran lebih tinggi.

**Input dan data.** Semua model memakai `$fillable` eksplisit (48 model diperiksa). Validasi lewat Form Request.
SQL mentah hanya berisi konstanta atau nilai bertipe integer. Foto produk dikirim sebagai data-URI, divalidasi
(PNG/JPEG/WebP, maksimum 3 MB) dan disimpan di database; tidak ada unggahan ke sistem berkas dan SVG ditolak.
Uang selalu bilangan bulat rupiah; mutasi dompet dan saldo dilakukan dalam transaksi dengan penguncian baris.

**Header dan CSP.** Middleware `SecurityHeaders` (global) dan `public/.htaccess` (berkas statis) memberi:
`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP/COEP, HSTS
(saat HTTPS), `Cache-Control: no-store` untuk `/api` dan `/sanctum`, dan penghapusan `X-Powered-By`.
- Halaman SPA: `script-src 'self'` ditambah **hash sha256** tiap skrip inline (dihitung dari `app.html` yang
  dibangun), tanpa `unsafe-inline` untuk skrip. `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`.
- Jawaban API: `default-src 'none'; frame-ancestors 'none'`.
- HTTP dialihkan ke HTTPS (kecuali `localhost` dan `127.0.0.1`).
- Dokumentasi API (`/docs/api`) hanya tersedia saat `APP_ENV=local`; di lingkungan lain 403.

**Kerahasiaan.** `.env` dan kode berada di luar `public_html`; `public/` hanya berisi `index.php`, `.htaccess`, dan
build SPA. Tidak ada rahasia di repo (Trivy secret scan 0). Kredensial FTP hanya di GitHub Secrets.

## Hasil yang sudah dijalankan (lokal, Desember 2026)

| Gerbang | Hasil |
| --- | --- |
| Pest | 177 lulus. Coverage di MariaDB 10.11: total 87,1%, `api/app/Modules` 90,0% |
| Larastan | 0 error (level 6) |
| Pint | bersih |
| Vitest | 74 lulus; coverage utils dan composables sekitar 78% |
| ESLint, typecheck | 0 error (1 peringatan `v-html` di `kartu.vue`: SVG QR dari `uqr`, bukan input pengguna) |
| composer audit | 0 temuan |
| npm audit | 0 critical; sisa moderate adalah alat build (lihat pengecualian) |
| Trivy | 0 kerentanan di `composer.lock` dan `package-lock.json`, 0 rahasia |
| SonarQube | Quality Gate **OK**: bug 0, kerentanan 0, security hotspot 0, coverage 85,6%, duplikasi 0,5%, 9 code smell |
| Playwright e2e | lolos pada mode dev dan pada build gabungan lewat Apache (CSP aktif, 0 error konsol) |
| ZAP baseline (pasif) | 0 FAIL; High/Medium hanya yang dikecualikan di bawah |
| ZAP API scan aktif | pemilik dan member, masing-masing 20 menit pada ±137 rute: 0 High/Medium di luar daftar IGNORE. Temuan nyata yang sudah diperbaiki ada di bagian di bawah |

## Temuan nyata dari pemindaian dan perbaikannya

| Temuan | Perbaikan | Dijaga oleh |
| --- | --- | --- |
| Header `Access-Control-Allow-Origin: *` pada semua jawaban API (bawaan Laravel tanpa `config/cors.php`). ZAP 10098, Medium. Cookie tidak ikut lintas-asal, tetapi API tidak perlu terbuka untuk asal lain. | `config/cors.php` dengan daftar asal kosong (isi `CORS_ALLOWED_ORIGINS` bila suatu hari perlu). | `SpaFallbackTest` (permintaan dan preflight dari asal asing tidak mendapat header CORS) |
| `POST /api/v1/pos/queue` dengan `type_id` yang tidak ada menghasilkan **500** (pelanggaran foreign key). | Validasi `exists:table_types,id`, ditambah penangkap umum: pelanggaran FK (MySQL 1452) pada API dijawab 422, bukan galat server. | `OpsTest`, `ErrorHandlingTest` |
| Setiap permintaan tanpa izin (401/403) menulis jejak tumpukan ke `laravel.log` karena `DomainFail` dilaporkan sebagai galat. Satu sesi ZAP membuat log **208 MB**: log bisa dipakai untuk memenuhi disk hosting. | `DomainFail` masuk `dontReport`; hanya galat sungguhan yang tercatat. | `ErrorHandlingTest` |
| Aturan pemindaian ZAP salah arah: pada percobaan pertama spesifikasi OpenAPI kehilangan prefiks `/api` sehingga yang dipindai halaman SPA, dan cookie sesi terpotong karena spasi. Hasil "0 temuan" waktu itu tidak sah. | `scripts/zap.ps1` dan `tools/security/zap-ci.sh` diperbaiki; sesi dibuktikan terbaca (`/pos/*` menjawab 200 untuk pemilik, 401 untuk member). | Pengamatan status HTTP pada laporan |

## Pengecualian dan alasannya

Daftar ZAP ada di `tools/security/zap-rules.tsv` (satu baris per pengecualian, dengan alasan).

| Temuan | Keputusan | Alasan |
| --- | --- | --- |
| ZAP 20020 Apache dengan kerentanan | IGNORE | Itu versi Apache server uji lokal (Laragon) dan hosting. Bukan bagian aplikasi; Rumahweb yang menambal Apache. Di CI memakai image `php:8.4-apache` terbaru. |
| ZAP 10055 CSP `style-src 'unsafe-inline'` | IGNORE | Pustaka UI (Reka UI, Tailwind) menulis gaya inline. Skrip tetap ketat tanpa `unsafe-inline`, jadi CSS tidak bisa dipakai menjalankan kode. |
| ZAP 10106 "HTTP Only Site" | IGNORE | Server uji berjalan lewat `http://localhost`. Di produksi `.htaccess` mengalihkan ke HTTPS dan HSTS aktif. Dicek ulang oleh ZAP baseline ke domain produksi setelah deploy pertama. |
| ZAP 10010 cookie `XSRF-TOKEN` tanpa HttpOnly | IGNORE | Pola Sanctum SPA: JavaScript harus membacanya untuk header `X-XSRF-TOKEN`. Cookie sesi tetap HttpOnly. |
| ZAP 10036 header `Server` membocorkan versi | Dibatasi | Diatur Apache hosting. Aplikasi menghapus `X-Powered-By`; di CI `ServerTokens Prod`. Level Low. |
| npm audit moderate (nuxt, nitro, glob, minimatch dan sejenisnya) | Diterima | Hanya alat build/dev yang berjalan di mesin pengembang dan CI, tidak ada di server produksi (hasil build adalah berkas statis). Perbaikannya butuh lompat versi mayor Nuxt; diperiksa ulang tiap kali Nuxt naik. Paket `tar` (High) sudah diperbaiki dengan `overrides`. |
| Larastan level 6 (rencana: ≥ 8) | Diterima | Level 6 sudah 0 error. Naik ke 7 atau 8 menuntut anotasi tipe generik di ratusan relasi Eloquent tanpa menambah keamanan. Bisa dinaikkan bertahap. |
| Sonar code smell (9) | Diterima | Sisa saran gaya aksesibilitas dan struktur yang tidak mengubah perilaku. Bug, kerentanan, dan hotspot 0. |
| Coverage halaman Vue di Sonar | Dikecualikan dari hitungan | Halaman, komponen, dan layout diuji Playwright (browser sungguhan) yang tidak menghasilkan coverage baris. Logika murni (`utils`, `composables`) dihitung dan lolos. |
| Penyedia: Laravel Boost, Scramble | Hanya dev | `require-dev`. Boost menyisipkan skrip inline yang melanggar CSP, jadi dimatikan di e2e (`BOOST_BROWSER_LOGS_WATCHER=false`) dan tidak ada di produksi (`composer install --no-dev`). |

## Hal yang belum diverifikasi (jujur)

- **Belum ada satu run `scripts/security.ps1` yang hijau semua dari awal sampai akhir.** Gerbang dibuktikan lewat beberapa run: SonarQube lulus di run penuh pertama; Trivy, e2e pada build gabungan, dan ZAP (0 High/Medium) lulus di run kedua; Pest (177 lulus, MariaDB) diulang terpisah setelah perbaikan terakhir pada `SpaController` dan tesnya. Kegagalan di antaranya berasal dari lingkungan (port 8002 dipakai server dev proyek lain di mesin ini, izin berkas container) dan sudah diperbaiki di skrip. Sebelum rilis sungguhan, jalankan `.scriptssecurity.ps1` sekali lagi sampai hijau.

- **CI GitHub Actions belum pernah dijalankan.** Berkas workflow sudah divalidasi dengan `actionlint`, dan bagian
  Apache-di-Docker untuk ZAP diuji lokal, tetapi run pertama di GitHub baru terjadi setelah repo di-push.
- **Produksi belum diuji.** Aturan `.htaccess` diuji di Apache Laragon, bukan di Apache Rumahweb. ZAP baseline ke
  domain produksi dijalankan setelah deploy pertama, bersama pemilik.
- **Layar yang hanya lolos lint dan typecheck, belum dibuka di browser:** layar member selain pendaftaran, kartu, dan
  pesan; halaman acara, loyalty, tetangga, laporan, dan pembukuan.
- ZAP API scan dibatasi waktu 20 menit per peran (pemilik, member) dan memakai spesifikasi OpenAPI otomatis
  (Scramble). Itu pemindaian aktif standar, bukan pengujian penetrasi manual; hasil bersih tidak membuktikan tidak ada
  celah. Rute logout, ganti PIN, blokir, setup, login, dan pendaftaran dikeluarkan supaya sesi uji tidak putus; rute itu dijaga oleh tes otorisasi dan tes fitur Pest.

## Daftar periksa produksi

- `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `SANCTUM_STATEFUL_DOMAINS` berisi domain
  produksi, `APP_KEY` baru khusus produksi.
- `composer install --no-dev` (tanpa Boost dan Scramble).
- MultiPHP INI: `display_errors=Off`, `expose_php=Off`. Pastikan AutoSSL aktif.
- User database hanya berhak atas satu database aplikasi.
- Isi `OWNER_SETUP_KEY` di `.env` sebelum situs dibuka, supaya orang asing tidak bisa mendaftar sebagai pemilik di antara deploy dan setup. Buat akun pemilik segera setelah deploy pertama; jalur setup menutup sendiri setelah pemilik ada.
- `APP_KEY` produksi disimpan aman dan tidak diganti (lihat respons insiden).
- Tinjau daftar staf, dan cadangkan database secara berkala.

## Respons insiden singkat

Cookie sesi dicuri atau akun dicurigai: nonaktifkan staf (Pengaturan), ubah PIN, dan hapus baris `sessions` terkait di
database. Kebocoran `.env`: ganti password database dan `OWNER_SETUP_KEY` segera. **Jangan mengganti `APP_KEY` begitu saja**: PIN di-HMAC dengan `APP_KEY` (pepper), jadi mengganti kunci membuat semua PIN staf dan member tidak cocok lagi dan semua sesi putus. Ganti `APP_KEY` hanya bila kunci itu terbukti bocor, dan siapkan reset PIN seluruh staf dan member sesudahnya. Simpan salinan `APP_KEY` produksi di tempat aman (pengelola password pemilik); tanpa kunci itu PIN tidak bisa dipulihkan dari cadangan database.
