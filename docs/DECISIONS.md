# Keputusan dan penyimpangan dari versi lama

Setiap penyimpangan dari `legacy/` dicatat di sini beserta alasannya. Aturan bisnis tidak diubah.

## Fase 2: skema database

Sumber: `legacy/migrations/0001_init.sql` (SQLite). Hasil: `api/database/migrations/`.
Diuji di MySQL 8.4.3 (Laragon, lokal) dan MariaDB 10.11 (versi hosting Rumahweb).

| Hal | Versi lama (SQLite) | Versi baru (MySQL/MariaDB) | Alasan |
|---|---|---|---|
| Waktu | Epoch milidetik (`INTEGER`) | `DATETIME(3)` UTC | Sesuai rencana A8. Zona tampil `Asia/Jakarta`. |
| Nama kolom waktu kejadian | `at` | `occurred_at` | `at` terlalu umum dan rawan salah baca. |
| Hari usaha | `TEXT` | `DATE` | Bisa dibandingkan dan diindeks dengan benar. |
| Uang | `INTEGER` | `BIGINT` rupiah bulat | Tetap bilangan bulat, tidak pernah float. |
| Persentase | `REAL` | `DECIMAL(5,2)` | Hindari kesalahan pembulatan float. |
| Tabel meja | `tables_` | `venue_tables` | Nama `tables` bentrok dengan kata kunci; suffix `_` jelek. |
| `settings.key` | `key` | `name` | `key` kata terlarang MySQL. |
| `season_awards.rank` | `rank` | `place` | `rank` kata terlarang MySQL 8 (fungsi window). |
| `hands.no`, `event_rounds.no` | `no` | `number` | Lebih jelas. |
| `accounts.system` | `system` | `is_system` | Konsisten dengan kolom boolean lain. |
| `game_log.text` | `text` | `message` | `text` nama tipe data. |
| Boolean | `INTEGER 0/1` | `BOOLEAN` | Di-cast ke bool oleh Eloquent. |
| `CHECK (... IN (...))` | CHECK | `ENUM` | Ditegakkan database tanpa fitur CHECK yang berbeda antar versi. |
| JSON (`options`, `pricing`, dll) | `TEXT` | `JSON` dengan default ekspresi | Di-cast ke array oleh Eloquent. |
| Indeks unik bersyarat (`WHERE ended_at IS NULL`) | Indeks parsial | Kolom turunan `STORED` + indeks unik | MySQL tidak punya indeks parsial. Nilai `NULL` dianggap berbeda, jadi baris lama bebas duplikat. |
| `auth_tokens` | Tabel token buatan sendiri | Dihapus | Diganti session Laravel + Sanctum SPA (rencana A5). |
| `nickname` unik tanpa peduli huruf | `COLLATE NOCASE` | Collation `utf8mb4_unicode_ci` | Sama perilakunya. Diuji. |
| `products.photo` | `TEXT NOT NULL DEFAULT ''` | `MEDIUMTEXT NULL` | MySQL tidak mengizinkan default untuk teks panjang. Tampilan memperlakukan `NULL` sebagai kosong. |
| Teks bebas pendek | `TEXT DEFAULT ''` | `VARCHAR(n) DEFAULT ''` | Batas panjang eksplisit (255/500/1000). |

Indeks unik bersyarat yang dipertahankan (semuanya diuji di `tests/Feature/SchemaTest.php`):

- satu sesi berjalan per meja (`one_running_session`)
- satu shift terbuka per staf (`one_open_shift`)
- satu game berjalan per meja (`one_game_per_table`)
- satu orang per kursi selama belum pergi (`one_seat_live`)
- satu member hanya di satu kursi selama belum pergi (`one_member_live`)

Kunci asing yang saling menunjuk (`payments` ke `reservations`/`shifts`, `bill_adjustments` ke `rewards`/`vouchers`,
`games` ke `events`) dipasang di migration terakhir karena tabel tujuannya dibuat belakangan.

Tabel yang tidak ada lagi: `auth_tokens`. Tabel yang ditambah: `sessions` (session Laravel).
Data awal (seeder) sama dengan versi lama dan aman dijalankan berulang: tidak menggandakan baris dan tidak
menimpa pengaturan yang sudah diubah pemilik.

Model Eloquent (`api/app/Models`) dibuat dari skema nyata dengan skrip generator. `Staff` dan `Member` memakai
`pin_hash` sebagai kata sandi. Relasi antar model ditambahkan di fase berikutnya sesuai kebutuhan.

## Catatan untuk fase berikutnya

- Pesan error dan nama tabel enum (`kasir`, `floor`, `tunai`, ...) tetap Bahasa Indonesia seperti versi lama.
- Role staf di database: `owner`, `kasir`, `floor`. Sifat supervisor adalah flag `supervisor`, bukan role.

## Fase 3 — fondasi & autentikasi

| Topik | Keputusan | Alasan |
|---|---|---|
| Hash PIN | HMAC dengan pepper dari APP_KEY, lalu `Hash::make` (bcrypt) | PIN hanya 6 angka; pepper membuat hash curian tidak bisa dipecahkan tanpa APP_KEY. |
| Kunci setup pemilik | `OWNER_SETUP_KEY` opsional; bila diisi wajib dikirim ke `/staff/setup` | Mencegah orang lain jadi pemilik bila situs terbuka sebelum setup. Isi sebelum go-live. |
| Daftar nama staf | `/staff/status` menampilkan id, nama, peran staf aktif | Dipertahankan dari versi lama (layar pilih nama). Risiko diterima: hanya nama, PIN tetap dikunci 5x gagal. |
| Validasi gagal | HTTP 422 (versi lama 400) | Standar Laravel; frontend membaca `error.code = validasi`. |
| Masa sesi | Session database; cookie 90 hari (SESSION_LIFETIME=129600), batas absolut staf 16 jam dicek di `AuthSessions` | Member jarang login ulang, staf harus login tiap shift. |
| Rate limit | login 10/menit/IP, register 10/jam/IP, setup 5/menit/IP, plus kunci PIN 5x → 15 menit | Lapis ganda: per IP dan per akun. |
| Remember token | Dimatikan (`getRememberTokenName` kosong) | Tabel tidak punya kolom itu. |
| Nomor HP | Disimpan format 62xxx | Konsisten untuk pencarian dan keunikan. |

## Fase 4 — logika murni (skor mahjong & tarif meja)

| Topik | Keputusan | Alasan |
|---|---|---|
| Sumber fixture | `fixtures/mahjong.json` dan `fixtures/pricing.json` dibuat dengan menjalankan mesin lama (`legacy/shared/mahjong.js`, `legacy/server/pricing.js`) | Perilaku lama jadi patokan; PHP dan TS harus sama persis, termasuk hal aneh (mis. 47 menit ditagih 45 karena toleransi 5). |
| Dua implementasi | PHP (`App\Modules\Game\Mahjong\*`, sumber kebenaran) dan TS (`web/app/utils/mahjong.ts`, pratinjau) lolos fixture yang sama | HP menampilkan pratinjau poin; server yang menetapkan skor. |
| Isi file TS | Tanpa teks panduan (deskripsi kombinasi, wajah ubin) | Itu urusan layar (Fase 7); mesin hanya butuh nama dan nilai. |
| Tarif meja | Hanya PHP (`App\Modules\Pos\Services\TablePricing::charge`), murni; "salinan tarif" dari database dibuat di Fase 6 | Harga selalu ditetapkan server. |
| Pembulatan sisa waktu | `floor(x + 0.5)` meniru `Math.round` JS | Beda dengan `round()` PHP untuk nilai negatif setengah. |
| Docker web | `fixtures/` di-mount read-only ke `/fixtures` | Vitest di kontainer perlu membaca fixture di luar `web/`. |

## Fase 5 — keuangan dan dompet

| Topik | Keputusan | Alasan |
|---|---|---|
| Cakupan | Jurnal, dompet (isi deposit, refund, koreksi poin, tier), kas manual, jurnal manual, akun, laba rugi, neraca, buku besar, arus kas, tutup/buka hari | Bagian yang tidak bergantung pada tagihan. Laporan omzet (`/report/sales`), bayar tagihan, batal tagihan, beli stok, setor tetangga, paket jam ada di Fase 6 bersama POS. |
| Jurnal tidak seimbang | `LogicException` (HTTP 500 umum) | Itu bug program, bukan salah input; detail masuk log. |
| Kunci hari | `JournalService::assertOpen()` dipanggil sebelum setiap tulisan uang | Sama seperti sistem lama: hari tutup tidak bisa bertambah transaksi. |
| Peran | Semua `/pos/finance/*` dan topup: kasir atau pemilik; laporan, jurnal manual, refund, koreksi poin, buka hari, kelola akun: pemilik | Mengikuti `app.js` lama. Kasir hanya mencatat biaya dan menutup hari ini. |
| Validasi | Jumlah uang harus bilangan bulat (422), bukan dibulatkan diam-diam | Lebih aman untuk uang. |
| Penguncian | Isi deposit, refund, dan koreksi poin memakai `lockForUpdate` pada baris member | Mencegah dua kasir mengisi bersamaan melewati batas saldo. |
| Nama kolom | `occurred_at` (bukan `at`), `is_system` (API tetap menampilkan `system`) | Konsisten dengan skema MySQL Fase 2. |

## Fase 6A — meja, sesi, dan tagihan dasar

| Topik | Keputusan | Alasan |
|---|---|---|
| Cara kerja Fase 6 | Dikerjakan bertahap (6A meja & tagihan, 6B bayar & batal, 6C produk/stok/tetangga/member/loyalty, 6D game, 6E operasional & publik) | Fase terbesar (~150 endpoint); tiap tahap lolos tes sebelum lanjut. |
| Dikerjakan di 6A | Denah meja, buka/perpanjang/pindah/bersihkan/hentikan meja, admin meja, buat tagihan, ganti member/label, tambah item (pilihan produk, stok, penggabungan baris), item manual, ubah jumlah, diskon (batas kasir, persetujuan supervisor, batas pemilik), diskon tier otomatis | Inti kasir yang tidak butuh jurnal pembayaran. |
| Ditunda | Bayar, batal tagihan lunas, hadiah/voucher di tagihan, game di meja (`game`, `seated` null/kosong di tampilan tagihan), `dp_available`, hentikan game saat meja berhenti | Bergantung pada 6B-6D; field-nya sudah ada di bentuk respons supaya layar tidak berubah nanti. |
| Mode sesi | Skema MySQL memakai `jam` (bukan `tetap`) untuk durasi dipesan di depan | Mengikuti validasi sistem lama (`terbuka`, `jam`, `paket`). |
| Id di tes | Tes mencari id meja lewat urutan tampilan, bukan angka tetap | Auto-increment MySQL tidak ikut di-rollback antar tes. |
| Helper tes | `financeStaff`, `financeActAs`, `financeMember` dipindah ke `tests/Pest.php` | Dipakai bersama banyak file tes. |

## Fase 6B — bayar & batal tagihan

| Topik | Keputusan |
|---|---|
| Bayar | `PaymentService`: metode tunai/qris/transfer/edc/deposit/dp/jam, total harus sama dengan tagihan (422), PIN member dicek di luar transaksi, saldo & tagihan dikunci, bayar ganda 409. |
| Batal | `VoidService`: persetujuan supervisor sebelum transaksi, stok, jurnal, deposit, jam, DP, poin dan voucher dikembalikan. Bug ditemukan tes: refund poin tukar tidak boleh membaca baris batal yang baru dibuat (urutan diperbaiki). |
| Potongan | `BillAdjustments`: tukar hadiah, voucher, hapus potongan (diskon manual butuh persetujuan). |
| Ditunda ke 6C | Laporan penjualan (`pos/report/sales`) dan peta jam sibuk; riwayat tagihan baru versi sederhana (100 terakhir). |

## Fase 6C — katalog, member, reservasi, pengaturan

| Topik | Keputusan |
|---|---|
| Laporan penjualan | `GET pos/report/sales` (`SalesReport`): kasir hanya hari ini. Peta panas pemakaian meja per jam **ditunda** (belum dibawa); semua angka lain ikut versi lama. Jam ramai dihitung di MySQL dengan offset WIB tetap +7. |
| Riwayat tagihan | `GET pos/bills/history?day=`: kasir hanya hari ini, menampilkan paid dan void. |
| Katalog | Modul baru `Catalog`: produk (owner simpan; semua staf lihat dan tandai habis), kategori, pembelian, koreksi stok, tetangga (saldo, simpan, setor). Foto produk hanya data-URI PNG/JPG/WebP. |
| Member | Daftar/cari/lookup/detail untuk semua staf; daftar member oleh kasir memakai aturan yang sama dengan daftar mandiri (setuju aturan, PIN 6 angka). Beli paket jam dan isi deposit hanya kasir/owner. |
| Hadiah & voucher | Nama hadiah/voucher tidak boleh berupa uang/saldo. Tukar poin dari halaman member: voucher berlaku 30 hari atau menit jam langsung masuk. |
| Reservasi | Bentrok meja dicek di dalam transaksi; DP hanya kasir/owner dan terjurnal (DP → hangus/kembali). |
| Pengaturan | Hanya kunci yang dikenal yang disimpan; hadiah juara ditolak bila berbau uang. |
| Ditunda | Dapur/bar/pesanan tetangga, panggilan meja, antrean, shift/absen, acara (6E); game, ranking (6D). |

## Fase 6D — game, hand, peringkat

| Hal | Keputusan |
| --- | --- |
| Modul | `Game` baru: `RuleBook` (info aturan), `HandComputer` (hitung hand, murni), `GameState` (posisi, tampilan), `GameService`, `Standings`. Mesin Mahjong (`Mahjong/`) tidak diubah. |
| Nama kolom | Mengikuti skema baru: `number` (dulu `no`), `occurred_at` (dulu `at`), `game_log.message`, `season_awards.place`. Respons API memakai nama baru yang sama. |
| Rute | Pemain: `play/table/{code}` (publik), `play/{join,guest,leave,setup,preview,hand,hand/{id}/cancel,end}` (member), `member/card`. Publik: `public/leaderboard`, `public/rules`. Staf: `pos/games…`, `pos/hands/{id}/{edit,void,approve}`, `pos/checks/game`. Owner: `pos/checks/pattern`, `checks/exclusion/remove`, `seasons/{key}/award`. |
| Hand besar | Hand menang dari member dengan poin ≥ `big_hand_faan` berstatus `tunda` dan baru masuk peringkat setelah disetujui staf. Hand dari staf langsung `final`. |
| Konkurensi | Baris game dikunci (`lockForUpdate`) saat duduk dan mencatat hand, supaya urutan hand dan dealer konsisten. |
| Poin loyalti | Tetap dari datang, jam, dan game (bukan dari menang). Poin "datang" sekali per hari usaha. |
| Skor ≠ uang | Tidak ada kolom atau alur uang di modul ini. Tidak ada perubahan aturan bisnis. |
| Ditunda ke 6E | Acara/turnamen (`registerEvents`), halaman publik pemain (`public/player/{nick}`, `public/tag/{code}`, beranda). |

## Fase 6E — operasional, pesanan, antrean, acara, halaman publik

| Hal | Keputusan |
| --- | --- |
| Modul | `Ops` baru: shift, absen, pesanan dapur/bar/tetangga, panggilan meja, pesanan tamu dari HP, antrean, halaman publik (venue, TV, pemain, tag NFC). Acara masuk modul `Game` (`EventService`). Dompet member (`member/wallet`, `member/redeem`) masuk modul `Member`. |
| Shift | Uang seharusnya dibaca dari jurnal kas sejak shift dibuka (bukan dari tabel pembayaran). Selisih wajib catatan. Hanya kasir dan owner. |
| Pesanan tamu | Masuk berstatus `menunggu`, tidak ikut total dan tidak memotong stok sampai diterima staf. Ditolak tidak ditagih. Batas 30 pesanan menunggu per tagihan (429) dan 20 jenis menu per kiriman. Rute tamu diberi pembatas laju. |
| Pengaturan | `SettingsService` kini singleton: satu cache per proses, dibersihkan saat `set()`. Tes yang mengubah pengaturan harus lewat `set()`, bukan `UPDATE` langsung. |
| Layar antrean publik | 404 bila `queue_public` mati. Hanya nama depan dan jumlah orang, tanpa nomor HP. |
| Acara | Hadiah ditolak bila berbau uang (aturan yang sama dengan hadiah juara). Undian meja diacak 200 kali untuk menghindari lawan yang sama. Daftar acara publik tidak menampilkan draf. Pendaftaran publik dibatasi kuota. |
| Nama kolom | `event_rounds.number`, `table_calls.occurred_at` (dulu `no`, `at`). |
| Belum ada (6F) | Kelola staf (`/staff`, PIN, blokir), tag NFC member, harga (`/pricing`), beranda pemilik (`/dashboard`, `/badges`, `/checks/money`), peta panas laporan. |

## Fase 6F — pengurusan, harga, beranda pemilik

| Hal | Keputusan |
| --- | --- |
| Modul | `Admin` baru: `StaffAdmin`, `MemberAdmin`, `PricingAdmin`, `Dashboard`. Semua 149 endpoint lama kini ada di v1 (lihat `docs/ENDPOINTS.md`). Fase 6 selesai. |
| Ganti PIN | Mengganti PIN staf atau member otomatis mengeluarkan sesi lama (sidik jari sesi memakai hash PIN), menggantikan tabel `auth_tokens` yang lama. Pemblokiran member juga memutus sesi. |
| Reset PIN member | Hanya kasir dan owner. Aplikasi lama mengizinkan semua staf, termasuk staf lantai. Ini sengaja diperketat karena PIN member membuka saldo. Pasang tag NFC tetap boleh semua staf. |
| Staf | Nama unik. Akun pemilik tidak bisa dinonaktifkan atau diubah perannya, dan staf tidak bisa menonaktifkan akunnya sendiri. |
| Harga | Disimpan dalam satu transaksi: salah satu isian tidak valid membatalkan semuanya. Tarif akhir pekan dan libur bila kosong mengikuti tarif sebelumnya (aturan lama). |
| Peta panas | Dibawa: persen meja terpakai per jam per hari usaha, hanya untuk rentang sampai 31 hari. Dipakai beranda untuk keterisian dan jam tersibuk. |
| Kode NFC | 10 huruf-angka acak (kapital), kode lama otomatis tidak berlaku. |

## Fase 7, langkah 1 — fondasi Nuxt

| Hal | Keputusan |
| --- | --- |
| Struktur | `app/utils` (format, nav, api-error, mahjong), `app/composables` (`useApi`, `useSession`, `usePoll`, `useNow`), `app/middleware` (`staff`, `member`), `app/layouts` (`pos`, `player`), `app/types/api.ts`. |
| Sesi | Dua keadaan terpisah (staf dan member) mengikuti dua guard di server. Halaman kasir memakai middleware `staff` dan bisa membatasi peran lewat `definePageMeta({ roles })`. Peran tetap dicek ulang di server. |
| Waktu | Server mengirim waktu UTC tanpa zona ("Y-m-d H:i:s.v"). `parseServerTime` membacanya sebagai UTC dan layar menampilkannya dalam WIB. |
| Arah `next` | Parameter `next` setelah masuk hanya boleh jalur internal (`/…`, bukan `//…`; kasir hanya `/pos…`), mencegah pengalihan ke situs lain. |
| Menu kasir | Pengelompokan dan hak akses menu mengikuti aplikasi lama, dipisah ke `navGroups` supaya bisa diuji. |

## Fase 7, langkah 2 dan 3 — layar kasir, pemain, uji browser

| Hal | Keputusan |
| --- | --- |
| Layar | Semua layar aplikasi lama sudah ada: pemain (`/m/{kode}`, `/pesan`, kartu), kasir (meja, tagihan, pesanan, reservasi, game, member, menu dan stok, pengaturan, tutup hari), TV dan ranking. |
| Persetujuan supervisor | `useSupervisor`: bila server menjawab 403 "supervisor", layar meminta staf dan PIN pemberi izin lalu mengulang permintaan yang sama dengan `{staff_id, pin}`. Dipakai untuk hapus tambahan, batal, dan edit hand. |
| `usePoll` | Jalur boleh berupa getter reaktif dan ada `reload()`, supaya layar yang berganti filter tidak perlu membuat pemanggil baru. |
| Dependensi baru | `uqr` (pembuat QR murni TypeScript, tanpa jaringan) untuk cetak QR dan NFC meja di Pengaturan. Alasan: QR tidak boleh bergantung pada layanan luar. |
| Cetak struk | Lewat `window.print()` dengan CSS `@media print` dan `@page` 58 atau 80 mm sesuai pengaturan. Tidak ada driver printer khusus. |
| Menu dan stok | Halaman pemilik memakai `/pos/products` (bentuk `{products, categories}`), belanja (`/pos/purchases`), koreksi stok, dan editor pilihan. Sebelumnya salah membaca respons sebagai array. |
| Uji e2e | Playwright di Docker (`scripts/e2e.ps1`) memakai database terpisah `huhuhaha_e2e` dan API di :8001. Skrip menolak jalan bila nama database bukan `huhuhaha_e2e`. Skrip mematikan seluruh pohon proses `artisan serve` (proses anak `php -S` sebelumnya tertinggal dan memperlambat uji berikutnya). |
| Bug nyata dari e2e | Menu tamu: kolom `options` terbaca sebagai string karena urutan penggabungan array di `GuestService` (sisi kiri menang). Diperbaiki dan dijaga tes. |
| Belum terverifikasi browser | Tampilan member selain pendaftaran, kartu, dan pesan; halaman acara, loyalty, tetangga, laporan, pembukuan. Sudah lolos lint dan typecheck, belum dijalankan di browser. |

## Fase 8 — build gabungan

| Hal | Keputusan |
| --- | --- |
| Build | `scripts/build.ps1`: `nuxt generate` (Docker) lalu salin `web/.output/public/*` ke `api/public`. Daftar hasil salinan disimpan di `api/public/.build-manifest`, jadi build berikutnya menghapus aset lama dan tidak pernah menyentuh `index.php` dan `.htaccess`. `api/public` di-gitignore kecuali dua file Laravel itu. |
| Fallback SPA | Dua lapis. `.htaccess` (Apache): bukan file, bukan `/api`, `/sanctum`, `/up` → `index.html`. `routes/web.php` (untuk `artisan serve` dan jaring pengaman) menyajikan `index.html` dengan aturan yang sama. Jalur `/api` dan `/sanctum` yang tak dikenal tetap 404 JSON, tidak pernah dijawab halaman. Diuji `SpaFallbackTest`. |
| HTTPS | `.htaccess` mengalihkan http ke https kecuali `localhost`, `127.0.0.1`, atau permintaan di belakang proxy yang sudah mengirim `X-Forwarded-Proto: https`. Variabel `HH_ALLOW_HTTP` hanya diset oleh konfigurasi Apache uji lokal. |
| Cache | `_nuxt/*` (nama berhash) `immutable` setahun. HTML, manifest, dan `sw.js` `no-cache`. |
| Uji | `scripts/e2e.ps1 -Merged` menjalankan alur e2e penuh terhadap build gabungan lewat Apache Laragon (`scripts/apache.ps1`, PHP lewat php-cgi/FastCGI), tanpa Nuxt dev. `mod_php` bawaan Laragon tidak dipakai karena bentrok versi DLL dengan PHP 8.4. |
| Batas `artisan serve` di Windows | Server bawaan PHP bersifat satu utas. Browser membuka koneksi spekulatif yang menahan antrean, sehingga uji multi-HP lewat `artisan serve` macet. Layar tunggal tetap jalan. Produksi memakai Apache, jadi ini hanya soal pengembangan. |

## Fase 9 — pengamanan dan uji keamanan

Hasil dan pengecualian lengkap ada di `docs/SECURITY.md`. Keputusan teknisnya:

| Hal | Keputusan |
| --- | --- |
| Urutan middleware | `AuthenticateStaff`, `AuthenticateMember`, `EnsureCashier`, `EnsureOwner` dipindah **sebelum** `SubstituteBindings` (`bootstrap/app.php`). Sebelumnya, route model binding berjalan lebih dulu, sehingga tamu mendapat 404 untuk ID yang tidak ada dan 401 untuk ID yang ada: celah untuk menebak ID. Ditemukan oleh tes matriks rute (`AccessControlTest`). |
| Header dan CSP | Dua lapis: middleware `SecurityHeaders` (jawaban Laravel) dan `.htaccess` (berkas statis). Halaman SPA memakai `script-src 'self'` + hash sha256 tiap skrip inline yang dihitung dari `app.html`, tanpa `unsafe-inline` untuk skrip. `style-src` memakai `'unsafe-inline'` karena gaya inline Reka UI/Tailwind; dicatat sebagai pengecualian ZAP 10055. COEP `require-corp` diaktifkan (ZAP 90004). `X-Powered-By` dihapus. |
| `app.html` | Build Nuxt menghasilkan `200.html`; build gabungan menyalinnya sebagai `app.html` dan tidak menyalin `index.html`. Dengan begitu `/` dan jalur SPA selalu lewat `SpaController` (yang menambahkan CSP berhash), bukan disajikan mentah oleh Apache. |
| Dokumentasi API | `/docs/api` (Scramble) hanya `APP_ENV=local`. Di lingkungan lain tertutup (403) dan tidak jatuh ke SPA. Scramble dan Laravel Boost `require-dev`, tidak ada di produksi (`--no-dev`). |
| Penyedia auth `users` | `config/auth.php` diberi provider `users` yang tidak dipakai (model `Staff`). Tanpa itu `scramble:export` gagal mencari `App\Models\User`. Tidak ada guard yang memakainya. |
| Pengurutan di MariaDB | Query papan pesanan, antrean, dan meja mendapat tie-breaker `id`. Tes `OpsTest` lolos di MySQL 8.4 tetapi gagal di MariaDB 10.11 (versi hosting) karena urutan baris dengan nilai sama berbeda. Pest sekarang dijalankan di MariaDB juga (`compose.security.yaml`, profil `coverage`). |
| Coverage | Dihitung hanya untuk logika: `api/app/Modules` ≥ 80% (gerbang), Vitest untuk `utils` dan `composables`. Halaman/komponen Vue dicakup Playwright dan dikecualikan dari hitungan Sonar. |
| Dependensi | `overrides: { tar: "^8.1.4" }` memperbaiki advisory High di rantai alat build. Sisa advisory moderate hanya alat build dan butuh lompat versi mayor Nuxt (lihat `docs/SECURITY.md`). |
| Alat uji | SonarQube dan Postgres-nya, php-cov (pcov, user non-root), dan ZAP berjalan di Docker (`compose.security.yaml`, `tools/security/`). Tidak ada yang dipasang permanen di mesin pemilik. Sandi admin SonarQube dibuat acak oleh `scripts/sonar.ps1` dan disimpan di `security-reports/` (di-gitignore). |
| Server uji ZAP | Apache Laragon dengan PHP lewat php-cgi/FastCGI (`scripts/apache.ps1`), karena `mod_php` bawaan Laragon bentrok versi DLL dengan PHP 8.4. Di CI, ZAP melawan image `php:8.4-apache` (`tools/security/php-apache.Dockerfile`) yang memakai `.htaccess` apa adanya. |
| Rute yang dikeluarkan dari ZAP API scan | logout, ganti PIN, blokir, setup, login: akan memutus sesi uji di tengah scan. Tetap diuji oleh tes Pest dan matriks akses. |
| CORS | `config/cors.php` baru dengan daftar asal kosong (`CORS_ALLOWED_ORIGINS` untuk perluasan). Bawaan Laravel membuka `*` untuk `api/*`. Ditemukan ZAP (10098). |
| Log galat | `DomainFail` tidak dilaporkan (`dontReport`). Sebelumnya setiap 401/403 menulis jejak tumpukan; log 208 MB setelah satu sesi pemindaian. |
| Foreign key | Penangkap umum: `QueryException` kode 1452 pada `/api` dijawab 422 `rujukan_tidak_valid`. Asal masalahnya (`POST /pos/queue` dengan `type_id` tak ada → 500) ditutup dengan validasi `exists`. |
| Level Larastan | Tetap level 6 (0 error). Rencana menyebut ≥ 8; ditunda karena butuh anotasi generik di banyak relasi tanpa dampak keamanan nyata. Lihat `docs/SECURITY.md`. |

## Fase 10 — CI/CD (berkas saja, belum dijalankan di GitHub)

| Hal | Keputusan |
| --- | --- |
| `ci.yml` | Setiap push dan PR: API (Pint, Larastan, Pest + coverage di MariaDB 10.11, gerbang 80% untuk Modules, composer audit), Web (ESLint, typecheck, Vitest, generate, npm audit High), e2e Playwright pada build gabungan (server `artisan serve` dengan `PHP_CLI_SERVER_WORKERS=4`, yang di Linux berjalan multi-proses), dan Trivy HIGH/CRITICAL. |
| `security.yml` | Manual dan mingguan. ZAP baseline + API scan (pemilik dan member) terhadap Apache di Docker (`tools/security/zap-ci.sh`), Trivy sampai MEDIUM, laporan sebagai artifact. |
| `deploy.yml` | Hanya `workflow_dispatch`, environment `production`, concurrency tunggal. Menolak commit yang CI-nya belum hijau. `vendor/` tidak diunggah (Composer dijalankan di server, Rumahweb menonaktifkan `proc_open` jadi `--no-scripts`). Tiga percobaan FTPS, lalu verifikasi `/up` dan `/build.txt`. Ringkasan run menyebut perubahan `composer.lock` dan migration. Tidak menjalankan perintah apa pun di server. |
| Tidak diotomatiskan | `migrate`, `config:cache`, dan `route:cache` di server: dijalankan pemilik di Terminal cPanel (`docs/DEPLOY.md`). Alasan: FTP tidak bisa menjalankan artisan, dan migration produksi sebaiknya sengaja. |
| `OWNER_SETUP_KEY` | Disarankan wajib di produksi: tanpa kunci, siapa pun yang membuka `/pos` lebih dulu setelah deploy bisa mendaftar sebagai pemilik. Sudah ada di kode, hanya perlu diisi di `.env`. |
| `APP_KEY` | PIN di-HMAC dengan `APP_KEY`, jadi kunci produksi tidak boleh diganti setelah ada akun dan harus dicadangkan. Dicatat di `docs/DEPLOY.md` dan `docs/SECURITY.md`. |

## Aturan HK New 18 ½ pedas (`hk18`)

Sumber: panduan aturan venue di huhu.tilerank.id (aturan yang ditandai "Dipakai di Huhuhaha Mahjong House"), dibaca 11 Des 2026. Pemilik meminta mengikuti aturan itu.

| Hal | Keputusan |
| --- | --- |
| Isi | Min 3 faan, maks 13 (lebih dari 13 dihitung 13). Poin setengah pedas 0–13 faan: 1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384. 62 combo yang bisa dipilih (id 101–162), sama dengan daftar TileRank. "Tanpa pola (ayam)" 0 faan tidak dijadikan combo. |
| Pembayaran | Tarik sendiri: tiap pemain lain 1×. Buangan: pembuang 2×, dua lainnya 1×. Dealer selalu bayar dan terima 2×. **Asumsi**: kelipatan dealer dikalikan dengan kelipatan pembuang (dealer yang membuang bayar 4×). Panduan TileRank tidak menyebut kasus ini, dan contohnya (5 faan: +96/−48/−24/−24) mengabaikan dealer. |
| Pencatatan | Hanya mode pilih combo. Pembaca ubin otomatis tetap khusus ORAMA. Tarik sendiri (+1) ditambahkan otomatis saat zimo. Combo yang hanya sah untuk zimo/buangan atau dealer/non-dealer dibuang oleh server. |
| Combo yang saling menggantikan | Hanya yang disebut panduan (mis. Satu warna menggantikan Satu warna campur, Tiga Naga menggantikan Pong Naga, Tertutup & Tarik Sendiri menggantikan Tarik sendiri + Semua di tangan, tangan yang selalu tertutup tidak dapat Semua di tangan). Yang tidak disebut boleh digabung; batas 13 faan membatasi dampaknya. |
| Putaran | Satu putaran angin 4 hand, dealer pindah setiap hand (pola aplikasi yang sudah ada). Aturan HK "dealer bertahan saat menang/seri" tidak diterapkan. |
| Tanpa kong/penalti poin | Kong sudah masuk faan tangan. Salah hu tidak punya penalti poin di aturan ini. |
| Belum | "Menang 7 bunga" sebagai menang instan, varian HK klasik dan HK New 18 tanpa pangkat, dan pemeriksaan hand besar (`big_hand_faan` = 30 tidak pernah tercapai di HK yang maks 13). |

## Poin 108: tangan istimewa dan versi pemula

Diminta pemilik 14 Des 2026. Sumber: panduan Poin 108 PB ORAMA 2026 di huhu.tilerank.id, dibaca 14 Des 2026. Panduan itu sendiri menyebut beberapa tafsirannya menunggu konfirmasi panitia.

| Hal | Keputusan |
| --- | --- |
| Tanpa Joker | Tidak ditambahkan ke tangan no. 7 sampai 16, karena nilainya sudah termasuk. |
| Selalu tertutup | Tujuh Pasangan, 13 Pusaka, dan 9 Pintu otomatis dapat Tangan Tertutup (+1), atau Menang dari Dinding Seluruhnya (+3) bila menang sendiri. |
| 13 Pusaka | Tidak digabung dengan Campuran Terminal. |
| Tujuh Pasangan | Ditambah 4 Deret Urut bila pasangannya juga terbaca empat deret dan satu pasangan. |
| Pasangan dan Trio Joker | Joker lain di tangan tetap dapat Setiap Joker. |
| Pemula (`orama108_pemula`) | Sama persis, hanya tanpa minimum 5 poin. Peringkatnya terpisah dari Poin 108 biasa. |
| Hand lama | Tidak dihitung ulang. Skor yang sudah tersimpan tetap. |

## Pemain memulai meja sendiri dari QR (`guest_start`)

Diminta pemilik 14 Des 2026. Versi lama mewajibkan kasir membuka meja.

| Hal | Keputusan |
| --- | --- |
| Cara | Member yang sudah masuk menekan "Mulai meja dan duduk". Tidak otomatis saat scan, karena timer dan tagihan langsung jalan dan tarifnya harus terlihat dulu. |
| Tagihan | Mode jam terbuka, atas nama member yang memulai. Kasir tetap bisa mengubah member, menghentikan waktu, dan menerima pembayaran. `started_by` dan `staff_id` kosong berarti dimulai pemain; jejaknya di log aktivitas (`meja_dimulai_pemain`). |
| Pengaman | Kasir cukup membuka shift, tidak perlu membuka meja (permintaan pemilik). Ditolak bila belum ada shift terbuka, meja dipesan orang lain dalam 60 menit, dipakai game acara, atau member masih punya tagihan meja terbuka. QR tidak membuktikan orangnya ada di venue, jadi kasir melihat tanda "dimulai pemain" di kartu meja. |
| Game sisa | Bila game rombongan lama lupa diselesaikan, game itu ditutup otomatis pada jam timernya berhenti. |
| Matikan | Pengaturan, Layanan tamu: isi 0. |

## Masuk staf dengan username dan password

| Hal | Keputusan |
|---|---|
| Masuk POS | Username dan password saja (permintaan pemilik). Pilih nama dan nomor HP dihapus, dan daftar staf tidak lagi terbuka untuk umum. |
| Akun lama | Username dibuat dari nama. PIN lama berlaku sebagai password sampai pemilik mengisi password baru di menu Staf. |
| PIN | Hanya untuk persetujuan supervisor (diskon besar, pembatalan). Wajib bagi supervisor, tidak perlu bagi staf lain. |
| Pengaman | 5 percobaan salah mengunci akun 15 menit. Pesan galat sama untuk username dan password yang salah. Mengganti password mengakhiri sesi lama. |

## Tutup kasir: POS dan Actual per metode

| Hal | Keputusan |
|---|---|
| Konsep | Mengikuti Report Daily Laksamana: tiap metode (tunai, QRIS, transfer, EDC) punya angka POS, Actual, dan Selisih. Hitung per pecahan uang dihapus. |
| Tunai | POS = modal laci shift pertama + kas masuk - kas keluar hari itu. Kasir mengetik semua uang di laci. |
| Wajib diisi | Actual untuk metode yang ada transaksinya. Kosong berarti belum dicek, bukan nol. |
| Catatan | Wajib bila selisih salah satu metode lebih dari Rp5.000. |
| Pembukuan | Hanya selisih tunai yang dijurnal. Bila hari dibuka lalu ditutup ulang, yang dijurnal hanya perubahannya. |
| Shift | Tutup kasir ikut menutup semua shift yang masih terbuka. |

## Fitur yang ditahan (`features_off`)

Diminta pemilik 14 Des 2026: Pesanan & dapur, Layar dapur, Menu & stok, Tetangga, dan Perlu dicek belum dipakai.

| Hal | Keputusan |
|---|---|
| Bawaan | Keempatnya mati. Pemilik menyalakannya di Pengaturan, Fitur yang dipakai. |
| Saat mati | Menu, tab bawah, kartu beranda, dan langkah "siap buka" yang terkait hilang, dan alamatnya kembali ke beranda. API dan datanya tetap ada; ini soal tampilan, bukan hak akses. |
| HP pemain | Bila Pesanan mati, tombol Pesan hilang dan server menolak pesanan tamu, karena tidak ada layar untuk menerimanya. Tagihan dan Panggil staf tetap ada. |
| Kasir | Bila Menu & stok mati, daftar menu di tagihan dan tombol Pesanan tanpa meja ikut hilang. "Tambah biaya lain-lain" tetap ada. |

## Bagi tagihan menurut lama duduk

Diminta pemilik 14 Des 2026, untuk meja yang isinya orang tidak saling kenal.

| Hal | Keputusan |
|---|---|
| Cara hitung | Sewa meja dipotong menurut waktu. Tiap potongan dibagi rata hanya di antara yang sedang duduk saat itu, jadi bagian orang yang sudah pulang tidak berubah karena yang lain lanjut main. |
| Sumber jam | Catatan kursi game (scan QR). Scan dalam 10 menit pertama dihitung sejak meja mulai. Kasir bisa mengubah jam, menambah, atau menghapus orang. Bila tidak ada yang scan, mulai dari empat orang yang duduk penuh. |
| Pesanan dan potongan | Pesanan dibagi rata atau ke satu orang. Diskon dan pajak mengikuti perbandingan bagian. Dibulatkan ke Rp100, sisanya masuk bagian terbesar supaya jumlahnya pas. |
| Pembayaran | Tiap orang satu baris dengan cara bayar sendiri. Nama tersimpan di `payments.payer_name` dan tercetak di struk. Poin belanja hanya untuk pembayar yang member; tamu yang disebut namanya tidak memberi poin ke member tagihan. |
| Bayar duluan | Tiap orang bisa membayar bagiannya kapan saja, juga saat meja masih jalan; setelah itu dihitung pulang dan tidak ditagih lagi. Atau satu orang melunasi semua atau sisanya setelah waktu dihentikan. Saat meja jalan tidak bisa pakai paket jam atau DP. |
| Pembukuan bayar duluan | Uangnya masuk kas atau bank pada hari diterima, lawannya akun 2-400 (titipan), jurnal `bayar_duluan`. Baru menjadi penjualan saat tagihan lunas. Pengembalian perlu persetujuan supervisor; membatalkan tagihan mengembalikan semuanya. |
| Kiriman ganda | Layar mengirim jumlah yang sudah dibayar menurutnya. Bila tidak cocok, server menolak, jadi tombol yang terkirim dua kali tidak menagih dua kali. |
| Penyimpanan | Nama dan jam tersimpan di `bills.split`, jadi sama di semua layar kasir. |

## Lihat per bulan

Beranda dan Laporan & keuangan bisa menampilkan satu bulan, sampai 36 bulan ke belakang. Bulan berjalan berhenti di hari ini.

## Scan QR meja dan tombol masuk di layar pemain

| Hal | Keputusan |
|---|---|
| Masuk dan Daftar | Di pojok kanan atas semua halaman umum, bukan lagi di tab bawah. |
| Tab bawah | Scan meja di tengah. Kalkulator faan masuk tab; Acara dan Meja pindah ke menu samping, beranda, dan halaman scan. |
| Pembaca QR | `jsqr` (Apache-2.0), dimuat hanya di halaman scan. iPhone tidak punya pembaca QR bawaan untuk situs web. Gambar dibaca di HP, tidak dikirim ke server. |
| Keamanan | Kamera diizinkan hanya untuk situs sendiri (`camera=(self)`). QR selain `/m/{kode}` ditolak, dan alamat situs di QR diabaikan. |
| Tanpa https | Browser melarang kamera langsung, jadi ada tombol Foto QR. |

## Papan TV

Satu papan besar yang berganti tiap 15 detik, bisa diubah di Pengaturan, Papan TV (permintaan pemilik, susunannya mengikuti layar TV TileRank; warna, teks, dan gambar milik sendiri). Aturan utama bulan ini selalu tampil. Aturan lain, jam bermain, malam ini, juara musim, dan hand terbesar hanya tampil bila ada isinya, supaya TV tidak menayangkan papan kosong.

## Kalender reservasi, DP, panduan, dan absensi

Diminta pemilik 14 Des 2026.

| Hal | Keputusan |
|---|---|
| Jadwal | Meja ke bawah, jam ke kanan, satu hari usaha (mulai jam pergantian hari). Meja yang sedang main dan perkiraan antrian ikut tampil. Ada juga tampilan 7 hari dan daftar. |
| Perkiraan antrian | Menurut urutan, dengan anggapan main 2 jam, melewati meja yang direservasi. Meja jam terbuka tidak ditebak. |
| DP reservasi | Meja yang dimulai dari reservasi mencatat `bills.reservation_id`. Hanya tagihan itu yang bisa memakai DP-nya. Sebelumnya DP tidak pernah muncul di layar bayar. |
| Aktifkan lagi | Ditolak bila mejanya sudah dipesan orang lain di jam yang sama. |
| Panduan | Halaman `/pos/panduan`, isinya mengikuti peran dan fitur yang menyala. Tombol tanda tanya di atas layar membuka topik halaman itu. |
| Absensi | Dihapus dari layar dan API. Tabel `attendance` dibiarkan supaya catatan lama tidak hilang. Shift kasir tetap ada di Tutup kasir. |

## Menu dipadatkan, laporan digabung, dan pengaturan berupa kartu

Diminta pemilik 14 Des 2026.

| Hal | Keputusan |
|---|---|
| Menu samping | Halaman sejenis digabung di bawah satu menu, pindahnya lewat tombol di atas halaman: Game & acara, Member & hadiah, Laporan & keuangan (dengan Perlu dicek), Harga & menu, Pengaturan & staf. Alamat tiap halaman tidak berubah. Kalau fitur lain di dalamnya dimatikan dan tinggal satu halaman, menunya memakai nama halaman itu. |
| Laporan & keuangan | Laporan dan Pembukuan jadi satu halaman, satu pilihan tanggal untuk semua bagian. `/pos/pembukuan` dialihkan. Pemilik mulai dari bulan ini, kasir tetap hanya hari ini dan hanya bisa mencatat biaya. |
| Istilah | Laba rugi ditulis Untung rugi, arus kas ditulis Uang masuk & keluar. Neraca, jurnal, buku besar, dan daftar akun dikumpulkan di Untuk akuntan dengan istilah aslinya. |
| Warna | Hijau = masuk atau untung, merah = keluar atau rugi, emas = perlu diperhatikan, biru = keterangan. |
| Pengaturan | Halaman depan berisi kartu dengan isi saat ini. Pilihan ya atau tidak memakai tombol Nyala/Mati yang langsung tersimpan, kode diganti daftar pilihan. Kunci pengaturan di API tidak berubah. |
| Tulisan | Dua ukuran terkecil di layar kasir dinaikkan (`html.pos-big`). Layar pemain tidak ikut. |
