# Huhu Haha

Sistem satu database untuk tempat mahjong. Versi 4 menyamai fitur kelas Tilerank dengan identitas
Huhu Haha sendiri, dan tetap memegang garis tanpa taruhan.

- `/pos` kasir dan back office, dikelompokkan menjadi:
  - **Tiap hari:** Beranda (ringkasan hari ini, daftar siap buka, peta jam ramai), Meja & kasir
    (kartu atau denah, jam terbuka, jam tetap dengan alarm, paket, happy hour otomatis, panggilan
    dari meja), Pesanan & dapur (layar dapur dan bar, pesanan dari HP tamu), Reservasi & antrian
    (DP reservasi, antrian datang langsung), Game & skor, Member, Acara, Tutup hari.
  - **Uang & laporan:** Laporan, Pembukuan, Perlu dicek (diskon besar, pembatalan, selisih laci,
    pola menang tidak biasa).
  - **Atur venue:** Harga & paket, Menu & stok (pilihan gula, suhu, pedas; tandai habis), Tetangga,
    Loyalty & voucher, Staf & absen (pemilik, kasir, staf lantai, supervisor, shift), Pengaturan.
- `/m/<kode>` halaman meja di HP pemain: duduk, catat hand dengan ketuk ubin atau pilih kombinasi,
  kong, penalti, pesan menu, lihat tagihan, panggil staf.
- `/` profil pemain, `/kartu` kartu member (deposit, jam main, voucher, tukar poin sendiri),
  `/ranking` peringkat malam ini, minggu, bulan, musim, `/acara` turnamen dan main bareng,
  `/aturan` panduan Poin 108 PB ORAMA dengan contoh ubin, `/tv` papan skor untuk TV.
- `/p/nama` profil publik pemain, `/k/kode` tujuan gantungan NFC.

Stack: Vite, React, Tailwind, Hono di Cloudflare Pages Functions, database Cloudflare D1.

## Deploy ke Rumahweb (yang dipakai sekarang)

Aplikasi jalan di hosting cPanel Rumahweb lewat menu Setup Node.js App, dengan database SQLite di
`~/huhuhaha-data/huhuhaha.db` (di luar folder aplikasi, jadi tidak tertimpa saat deploy). Tabel dibuat
otomatis saat aplikasi pertama kali jalan.

- Deploy: GitHub, tab Actions, Deploy ke domain, Run workflow. Tidak jalan otomatis saat push.
- `npm run build:hosting` membuat `deploy-out/` (app.js satu file, public/, tmp/restart.txt) yang di-upload lewat FTP.
- Coba di komputer: `npm run build:hosting && npm start` lalu buka http://127.0.0.1:3000.
- Butuh Node.js 22.13 ke atas (memakai node:sqlite bawaan Node).
- Cadangkan file database secara berkala dari File Manager cPanel.

## Alternatif: deploy ke Cloudflare (sekitar 15 menit)

1. Upload folder ini ke GitHub.
2. Di komputer, jalankan:

   ```bash
   npm install
   npx wrangler login
   npx wrangler d1 create huhuhaha
   ```

3. Salin `database_id` dari hasil perintah itu ke `wrangler.toml`, lalu commit.
4. Buat tabel dan data awal di database online:

   ```bash
   npm run db:remote
   ```

5. Di Cloudflare: Workers & Pages, Create, Pages, Connect to Git, pilih repo ini.
   Build command `npm run build`, output `dist`.
6. Setelah terbit, **langsung buka `/pos`** dan buat akun pemilik. Orang pertama yang
   membuka halaman itu menjadi pemilik, jadi jangan bagikan link sebelum langkah ini selesai.
7. Pasang domain, lalu cetak QR dari Pengaturan. QR memakai alamat saat dicetak, jadi
   cetak setelah domain final terpasang.

## Yang harus diisi sebelum dipakai

Semua lewat `/pos`:

- Harga dan HPP minuman, harga makanan tetangga, nomor WhatsApp dan komisi tetangga.
  Data bawaan hanya contoh.
- Jenis meja dan tarif (hari kerja, akhir pekan, libur), paket, happy hour, hari libur,
  paket jam member, dan tombol diskon di Harga & paket.
- Gambar QRIS, logo, dan nama venue di Pengaturan.
- Akun kasir, staf lantai, dan supervisor di Staf & absen.
- Pembukuan: Catat transaksi, Setor modal untuk saldo awal laci dan bank.
- Stok awal 0. Catat belanja di Menu dan stok supaya stok dan persediaan masuk pembukuan.
- Aturan deposit, poin, tier, dan hadiah tukar poin di menu Loyalty.

## Uang dan pembukuan

Setiap transaksi uang langsung membuat jurnal double-entry, jadi laba rugi, neraca, dan arus kas
selalu sesuai transaksi kasir. Tidak ada input ulang.

- **Bayar tagihan** bisa campur: tunai, QRIS, dan deposit beberapa member sekaligus. Bayar dengan
  deposit wajib PIN pemilik saldo. Potongan QRIS dicatat sebagai biaya bank.
- **Makanan tetangga** dicatat sebagai utang ke tetangga. Yang jadi pendapatan hanya komisi.
  Setoran ke tetangga mengurangi utang.
- **Deposit member** dicatat sebagai utang ke member, bukan pendapatan, sampai dipakai. Bonus isi
  deposit dicatat sebagai biaya promosi. Neraca mengecek total deposit di buku sama dengan jumlah
  saldo semua member.
- **Belanja bahan** menambah stok dan persediaan. HPP dihitung rata-rata. Koreksi stok masuk
  ke akun selisih persediaan.
- **Tutup hari**: hitung uang laci per pecahan, cocokkan QRIS, selisih masuk akun selisih kas.
  Setelah ditutup, hari itu terkunci. Hanya pemilik yang bisa membuka kembali, dan tercatat di log.
- Hari usaha berganti jam 04.00 (bisa diubah), jadi transaksi lewat tengah malam masuk hari yang sama.
- Kasir hanya melihat omzet hari ini dan hanya bisa mencatat biaya. Diskon manual, batal tagihan
  lunas, pengembalian deposit, koreksi poin, jurnal manual, dan laporan keuangan khusus pemilik.

## Loyalty

- **Poin belanja** dari uang yang dibayar (bawaan 1 poin per Rp10.000, makanan tetangga tidak
  dihitung). Ditukar di kasir dengan minuman gratis atau potongan tagihan.
- **Tier** Member, Silver, Gold dari belanja 90 hari terakhir. Diskon tier otomatis untuk sewa meja
  dan minuman sendiri.
- **Poin datang dan jam main** (bawaan +2 per kunjungan, +1 per jam main). Sengaja tidak ada poin
  dari menang atau skor.
- **Paket jam main prabayar** dicatat sebagai titipan sampai dipakai bayar sewa meja.
- **Voucher** berkode dari tukar poin atau pemberian pemilik. Bukan uang dan tidak bisa dicairkan.
- **Skor permainan terpisah total** dari poin belanja, deposit, dan jam main.

## NFC

Tidak perlu aplikasi: tag NFC cukup berisi alamat web, dan bisa dibaca iPhone maupun Android.

- **Stiker meja:** tulis alamat `/m/<kode meja>` yang sama dengan QR (lihat Pengaturan).
- **Gantungan member:** di menu Member tekan Hubungkan, lalu tulis alamat `/k/<kode>` ke tag.
  Di HP Android dengan Chrome bisa langsung dari POS, selain itu pakai aplikasi NFC Tools.
- Kode gantungan bukan kunci: pemiliknya tetap memasukkan PIN. Gantungan hilang cukup dibuatkan
  kode baru, dan kode lama langsung tidak berlaku.

Tag yang disarankan: NTAG213 atau NTAG215.

## File demo

`npm run demo` menghasilkan `demo-out/huhuhaha-mobile.html` dan `huhuhaha-web.html`. Isinya aplikasi
yang sama, dengan server dan database berjalan di dalam browser dan data contoh. Perubahan hilang
saat halaman dimuat ulang. Data contoh 30 hari operasional dibuat lewat API yang sama dengan
jam dimundurkan, jadi omzet, neraca, deposit, dan tutup hari di demo saling cocok. Data riwayat itu
dibuat sekali saat build (butuh Playwright dan Chromium), disimpan di dalam file, lalu digeser ke
tanggal hari ini saat dibuka. Hanya kegiatan hari ini yang dibuat di HP, jadi demo terbuka dalam
beberapa detik. `HH_ASM=1 npm run demo` membuat versi tanpa WebAssembly untuk halaman Artifact.

## Aturan skor

- Aturan utama Poin 108 PB ORAMA: 35 kombinasi, minimal 5 poin, menang sendiri 8× poin, makan
  buangan 6× poin untuk pemenang dan 1× untuk dua pemain yang tidak membuang. Kong +3 atau +6,
  penalti +5 untuk tiap pemain lain. Satu babak 8 hand, dealer selalu pindah.
- Pilihan lain: Chicken Hand dan Skor bebas (total meja harus nol).
- Server selalu menghitung ulang skor dari ubin atau kombinasi. Angka dari HP diabaikan.
- Hand besar (bawaan 30 poin ke atas) yang dicatat pemain ditahan sampai staf menyetujui.
- Pemain hanya bisa membatalkan hand yang ia catat sendiri, paling lama 10 menit. Staf bisa
  memperbaiki dan membatalkan, semuanya tercatat di riwayat game.
- Juara musim butuh minimal jumlah game tertentu. Pemilik bisa mengeluarkan pemain dari peringkat
  musim dari menu Perlu dicek.

## Batas yang disengaja

- Data permainan tidak punya kolom uang. Skor tidak bisa ditukar apa pun selain posisi ranking.
- Deposit tidak bisa dipindah antar member, tidak bisa dipakai di luar Huhu Haha, dan hanya bisa
  dicairkan ke pemiliknya oleh pemilik usaha. Ini mencegah deposit dipakai sebagai alat bayar
  taruhan antar pemain.
- Hadiah juara musim dan hadiah tukar poin yang berupa uang, voucher, atau saldo ditolak server.

Jangan menambahkan transfer saldo, taruhan, atau hadiah uang dari skor: risikonya pidana perjudian
(KUHP Pasal 426 dan 427), bukan sekadar aturan aplikasi.

Deposit adalah uang tamu yang disimpan di usaha. Aturan Bank Indonesia tentang uang elektronik
tertutup dan batas nilainya sudah berubah sejak PBI 23/6/2021. Sebelum deposit dipromosikan besar,
tanyakan ke konsultan hukum apakah perlu izin, dan pertahankan batas saldo maksimal.

## Pengembangan lokal

```bash
npm install
npm run build
npm run db:local
npm run pages        # http://127.0.0.1:8788
npm run test:unit
node tests/mahjong.test.mjs              # 20 contoh tangan dari panduan resmi
node tests/mem.mjs tests/finance.mjs     # skenario pembukuan lengkap, database di memori
node tests/mem.mjs tests/v4.mjs          # harga, paket, shift, DP, game, acara, voucher
node tests/e2e.mjs        # alur browser, database kosong
node tests/security.mjs   # jalankan setelah e2e, pada database yang sama
npm run demo && node tests/demo.mjs
```

## Belum termasuk

Booking online oleh tamu, QRIS dinamis otomatis, membaca ubin dari foto, bahasa Inggris,
cetak langsung ke printer thermal tanpa dialog, dan penyusutan aset tetap. Kasir mengonfirmasi QRIS dari notifikasi resmi, struk dicetak lewat
dialog browser (kertas 58 atau 80 mm), dan pembelian aset dicatat lewat jurnal manual.
