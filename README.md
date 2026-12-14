# Huhu Haha Mahjong House

Sistem satu database untuk tempat mahjong: kasir dan back office, halaman meja di HP pemain, kartu member,
ranking, acara, dan papan skor TV. Garisnya tetap **tanpa taruhan**.

Domain: <https://huhuhahamahjonghouse.com> (hosting cPanel Rumahweb).

## Fitur

- `/pos` kasir dan back office
  - **Tiap hari:** Beranda (ringkasan, daftar siap buka, peta jam ramai), Meja dan kasir (kartu atau denah, jam
    terbuka, jam tetap dengan alarm, paket, happy hour otomatis, panggilan dari meja), Pesanan dan dapur, Reservasi
    dan antrian, Game dan skor, Member, Acara, Tutup hari.
  - **Uang dan laporan:** Laporan, Pembukuan, Perlu dicek (diskon besar, pembatalan, selisih laci, pola menang tidak biasa).
  - **Atur venue:** Harga dan paket, Menu dan stok, Tetangga, Loyalty dan voucher, Staf, Pengaturan.
  - **Bantuan:** Panduan pemakaian menurut peran (isinya di `web/app/utils/guide.ts`).
- `/m/<kode>` halaman meja di HP pemain: duduk, catat hand, kong, penalti, pesan menu, lihat tagihan, panggil staf.
- `/` profil pemain, `/kartu` kartu member (deposit, jam main, voucher, tukar poin), `/ranking`, `/acara`,
  `/aturan` (Poin 108 PB ORAMA), `/tv` papan skor, `/p/<nama>` profil publik, `/k/<kode>` tujuan tag NFC.

## Teknologi

| Bagian | Isi |
| --- | --- |
| `api/` | Laravel 13, PHP 8.4, MySQL/MariaDB, Sanctum (SPA, cookie sesi), modul per domain di `app/Modules/*`, Pest, Pint, Larastan |
| `web/` | Nuxt 4 (SPA, `ssr: false`), Nuxt UI 4, Tailwind 4, PWA, Vitest, Playwright |
| Produksi | Satu domain: Laravel melayani `/api` dan juga build Nuxt yang disalin ke `api/public` |
| `scripts/`, `tools/` | Skrip lokal (PowerShell), konfigurasi uji keamanan |
| `docs/` | `DEPLOY.md`, `SECURITY.md`, `ENDPOINTS.md`, `DECISIONS.md`, `PLAN-LARAVEL.md` |

Versi lama (Vite + React + Hono + D1/SQLite, lalu Node.js di cPanel) sudah dihapus dari pohon kerja. Isinya tetap ada
di riwayat git (commit `053d66d` dan sebelumnya).

## Menjalankan di komputer (Windows + Laragon)

Prasyarat: Laragon (PHP 8.4, MySQL 8.4), Docker Desktop (untuk Nuxt, uji browser, dan alat keamanan).
Alasannya Docker: Smart App Control Windows memblokir binary native alat build Node di host, jadi sisi Nuxt berjalan
di container Linux. Laravel dan MySQL berjalan langsung di Laragon.

```powershell
. .\scripts\env.ps1                      # PHP, Composer, MySQL Laragon masuk PATH sesi ini
mysql -uroot -e "CREATE DATABASE huhuhaha CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
cd api; composer install; copy .env.example .env; php artisan key:generate
# isi DB_DATABASE=huhuhaha di api\.env, lalu:
php artisan migrate --seed; cd ..
.\scripts\dev.ps1                        # Laravel :8000 + Nuxt :3000 -> buka http://localhost:3000
```

Pertama kali membuka `/pos`, layar setup meminta pembuatan akun pemilik. Seeder mengisi pengaturan, harga, dan menu
contoh (bukan akun); pemilik menggantinya lewat `/pos`.

Dokumentasi API interaktif (hanya lokal): <http://localhost:8000/docs/api>.

## Tes dan pemeriksaan

```powershell
cd api; php vendor/bin/pest                    # tes API (butuh database huhuhaha_test)
php vendor/bin/pint --test; php vendor/bin/phpstan analyse
.\scripts\web.ps1 lint; .\scripts\web.ps1 typecheck; .\scripts\web.ps1 test
.\scripts\e2e.ps1                              # Playwright: alur lengkap (mode dev)
.\scripts\build.ps1; .\scripts\e2e.ps1 -Merged # Playwright pada build gabungan lewat Apache dengan CSP ketat
```

### Uji keamanan

```powershell
.\scripts\security.ps1          # semua gerbang: kualitas kode, tes + coverage (MariaDB), audit dependensi, Trivy,
                                # e2e, SonarQube, OWASP ZAP. Ringkasan di security-reports\summary.md
.\scripts\security.ps1 -Quick   # tanpa e2e, SonarQube, ZAP
```

Hasil, pengecualian, dan daftar periksa produksi ada di [docs/SECURITY.md](docs/SECURITY.md).

## CI dan deploy

- `.github/workflows/ci.yml`: setiap push dan pull request (Pint, Larastan, Pest di MariaDB, ESLint, typecheck,
  Vitest, build, audit, Trivy, Playwright).
- `.github/workflows/security.yml`: manual dan mingguan (ZAP baseline + API scan, Trivy).
- `.github/workflows/deploy.yml`: **manual saja** (Actions → Deploy → Run workflow), hanya untuk commit dengan CI hijau.

Langkah pengaturan server dan deploy ada di [docs/DEPLOY.md](docs/DEPLOY.md).

## Struktur

```
api/        Laravel (app/Modules/*, database/migrations, tests/)
web/        Nuxt (app/pages, app/components, app/composables, tests/e2e)
fixtures/   Kasus skor dan harga yang dipakai bersama oleh tes PHP dan TypeScript
scripts/    dev, build, e2e, security, sonar, zap (PowerShell)
tools/      konfigurasi dan Dockerfile alat keamanan
docs/       dokumentasi
```
