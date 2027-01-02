import type { StaffRole } from '~/types/api'

/**
 * Isi halaman Panduan. Nama tombol di sini harus sama persis dengan yang tampil di layar,
 * jadi kalau sebuah tombol berganti nama, ubah juga langkahnya.
 */
export interface GuideTopic {
  id: string
  group: string
  title: string
  icon: string
  /** Satu kalimat: kapan topik ini dipakai. */
  intro: string
  steps: string[]
  /** Hal yang sering ditanya atau bikin salah. */
  notes?: string[]
  /** Halaman yang dibahas. Dipakai untuk tombol buka halaman dan tombol bantuan di atas layar. */
  to?: string
  /** Awalan alamat untuk tombol bantuan, bila berbeda dari `to`. */
  match?: string
  roles?: StaffRole[]
  /** Kunci fitur di FEATURES. Topik hilang bila fiturnya dimatikan. */
  feature?: string
}

const MONEY: StaffRole[] = ['owner', 'kasir']
const OWNER: StaffRole[] = ['owner']

export const GUIDE: GuideTopic[] = [
  // Mulai dari sini
  {
    id: 'persiapan', group: 'Mulai dari sini', title: 'Persiapan sebelum buka pertama kali', icon: 'i-lucide-rocket', roles: OWNER, to: '/pos', match: '/pos',
    intro: 'Dikerjakan sekali oleh pemilik. Beranda juga menampilkan daftar langkah yang belum selesai.',
    steps: [
      'Pengaturan, Nama, alamat & logo: isi nama, alamat, WhatsApp, dan logo.',
      'Pengaturan, Menu yang tampil: matikan fitur yang belum dipakai.',
      'Pengaturan, Meja & denah: tambah meja dan pilih jenisnya.',
      'Harga & paket: isi tarif per jam tiap jenis meja, aturan hitung sewa, dan paket.',
      'Pengaturan, QRIS & potongan bank: pasang gambar QRIS.',
      'Pengaturan, Cetak QR meja: tekan Cetak semua QR, lalu tempel satu di tiap meja.',
      'Staf: buat akun untuk tiap kasir dan staf lantai.',
      'Laporan & keuangan, Catat biaya: catat modal awal lewat Setor modal.',
    ],
  },
  {
    id: 'alur', group: 'Mulai dari sini', title: 'Alur satu hari', icon: 'i-lucide-sun',
    intro: 'Urutan kerja dari buka sampai tutup. Tiap langkah punya topiknya sendiri di panduan ini.',
    steps: [
      'Kasir masuk, lalu buka shift di menu Tutup kasir dengan mengisi modal laci.',
      'Tamu datang: cek reservasi dulu. Kalau semua meja penuh, masukkan ke antrian.',
      'Mulai meja di Meja & kasir. Tamu scan QR di meja untuk mencatat skor.',
      'Tamu selesai: hentikan waktu, terima pembayaran, cetak struk.',
      'Tutup kasir setelah semua meja selesai dan semua tagihan lunas.',
    ],
    notes: ['Permainan lewat tengah malam tetap masuk hari yang sama. Hari baru dimulai pada jam pergantian hari di Pengaturan, bawaannya jam 04.00.'],
  },
  {
    id: 'masuk', group: 'Mulai dari sini', title: 'Masuk dan peran staf', icon: 'i-lucide-key-round',
    intro: 'Tiap orang memakai akunnya sendiri, supaya catatan siapa melakukan apa tetap benar.',
    steps: [
      'Buka halaman kasir, isi username dan password, lalu tekan Masuk.',
      'Untuk ganti orang, tekan tombol keluar di samping nama, di bawah menu.',
    ],
    notes: [
      'Pemilik: semua menu. Kasir: meja, pembayaran, member, laporan. Staf lantai: meja, skor, dan antrian, tanpa menerima uang. Pemilik bisa mengubah menu tiap peran di halaman Staf.',
      'Staf masuk lagi tiap 16 jam.',
      'Lupa password: pemilik menggantinya di Pengaturan & staf, bagian Staf.',
    ],
  },

  // Tiap hari
  {
    id: 'meja', group: 'Tiap hari', title: 'Mulai meja', icon: 'i-lucide-grid-2x2', to: '/pos/meja',
    intro: 'Saat tamu duduk dan mulai main.',
    steps: [
      'Buka Meja & kasir, lalu tekan Mulai meja di meja yang kosong.',
      'Pilih cara sewa. Jam terbuka: dihitung sampai selesai. Jam tetap: lama main ditentukan di awal. Paket: harga tetap untuk durasi tertentu.',
      'Isi nama tamu atau pilih member. Boleh dikosongkan.',
      'Tekan Mulai meja. Tagihannya langsung terbuka.',
    ],
    notes: [
      'Tamu juga bisa memulai sendiri dengan scan QR meja, kalau diizinkan di Pengaturan.',
      'Kartu meja menjadi kuning dan berbunyi saat waktunya hampir habis, lalu merah kalau lewat. Tekan Tambah waktu kalau tamu mau lanjut.',
      'Tamu pindah tempat: tekan Pindah meja, lalu Pindah ke sini di meja tujuan.',
      'Harga dikunci saat meja dimulai. Perubahan tarif tidak mengubah meja yang sudah jalan.',
    ],
  },
  {
    id: 'bayar', group: 'Tiap hari', title: 'Terima pembayaran', icon: 'i-lucide-wallet', roles: MONEY, to: '/pos/meja', match: '/pos/tagihan',
    intro: 'Saat tamu selesai main.',
    steps: [
      'Buka tagihan dengan menekan kartu mejanya. Di HP, jumlah dan tombol Bayar selalu ada di bawah layar.',
      'Tekan Selesai main, hentikan waktu.',
      'Pasang voucher atau diskon kalau ada.',
      'Tekan Bayar, lalu pilih cara bayar. Untuk tunai, isi uang diterima supaya kembaliannya terhitung.',
      'Bayar dengan dua cara: tekan cara kedua di Tambah cara bayar, lalu atur nominalnya sampai muncul tulisan Pas.',
      'Tekan Selesaikan pembayaran, lalu Cetak struk.',
    ],
    notes: [
      'QRIS dan transfer: cek uang masuk di aplikasi bank sendiri, jangan percaya foto layar dari tamu.',
      'Deposit dan jam main perlu PIN yang diketik sendiri oleh member.',
      'Diskon besar dan Batalkan tagihan perlu persetujuan supervisor.',
      'Ada makanan tetangga yang belum diproses? Muncul peringatan di tagihan. Pastikan dulu pesanannya ada sebelum menerima uang.',
    ],
  },
  {
    id: 'bagi', group: 'Tiap hari', title: 'Bagi tagihan per orang', icon: 'i-lucide-split', roles: MONEY,
    intro: 'Untuk satu meja yang isinya tidak saling kenal, atau datang dan pulangnya berbeda.',
    steps: [
      'Selagi meja berjalan, tekan Ada yang pulang duluan? Bayar bagiannya. Setelah waktu meja dihentikan, tekan Bagi menurut lama duduk.',
      'Periksa nama, jam Datang, dan jam Pulang. Orang yang scan QR terisi otomatis. Sisanya lewat Tambah orang.',
      'Kalau ada pesanan, pilih milik siapa atau biarkan Dibagi rata.',
      'Satu orang mau pulang duluan: tekan tombol bayar di namanya, lalu Terima pembayaran.',
      'Yang lain bisa bayar sendiri-sendiri, atau satu orang melunasi semuanya setelah waktu meja dihentikan.',
    ],
    notes: [
      'Tiap potongan waktu hanya dibagi di antara orang yang sedang duduk saat itu.',
      'Salah catat: tekan Kembalikan di nama orangnya. Perlu persetujuan supervisor.',
    ],
  },
  {
    id: 'reservasi', group: 'Tiap hari', title: 'Reservasi', icon: 'i-lucide-calendar-days', to: '/pos/reservasi',
    intro: 'Tamu memesan meja untuk nanti.',
    steps: [
      'Buka Reservasi & antrian. Baris adalah meja, kolom adalah jam.',
      'Klik bagian kosong di meja dan jam yang diminta, atau tekan Reservasi baru.',
      'Isi nama, nomor WhatsApp, dan jumlah orang. Pilih lama main dalam jam, mulai dari 1 jam, lalu tekan Simpan reservasi.',
      'Kalau ada uang muka: klik bloknya, lalu Catat DP.',
      'Saat tamu datang: klik bloknya, tekan Tamu datang, pilih meja, lalu Mulai meja.',
    ],
    notes: [
      'DP otomatis dipotong saat bayar, asalkan mejanya dimulai dari reservasi itu.',
      'Dua reservasi di meja dan jam yang sama ditolak.',
      'Tamu tidak jadi datang: tekan Batal atau Tidak datang. DP-nya diselesaikan lewat Urus DP, hangus atau dikembalikan.',
      'Tampilan 7 hari untuk melihat satu minggu, Daftar untuk melihat yang batal.',
    ],
  },
  {
    id: 'antrian', group: 'Tiap hari', title: 'Antrian', icon: 'i-lucide-users', to: '/pos/reservasi?tab=antrian',
    intro: 'Tamu datang langsung, tapi semua meja penuh.',
    steps: [
      'Buka Reservasi & antrian, tab Antrian datang langsung.',
      'Isi nama dan jumlah orang, lalu tekan Masukkan antrian.',
      'Beri tahu tamu perkiraan jamnya. Di jadwal, perkiraan tampil sebagai kotak putus-putus.',
      'Meja siap: tekan Panggil lewat WA atau Tandai dipanggil.',
      'Tamu duduk: pilih mejanya di Dudukkan di. Meja langsung mulai.',
    ],
    notes: ['Perkiraan menganggap tiap tamu main 2 jam. Meja jam terbuka tidak ikut dihitung, karena selesainya tidak diketahui.'],
  },
  {
    id: 'pesanan', group: 'Tiap hari', title: 'Pesanan dan dapur', icon: 'i-lucide-chef-hat', to: '/pos/pesanan', feature: 'pesanan',
    intro: 'Mengurus pesanan makanan dan minuman sampai diantar.',
    steps: [
      'Pesanan dari HP tamu muncul di atas. Tekan Terima atau Tolak.',
      'Minuman dan makanan sendiri: tekan Mulai buat, Siap, lalu Sudah diantar.',
      'Makanan tetangga: tekan Kirim WA, kirim pesannya di WhatsApp, lalu tekan Sudah dikirim. Setelah tetangga membalas tekan Diproses, dan Sudah diantar kalau makanannya sampai.',
      'Tetangga kehabisan atau tutup: tekan Hapus dan pilih alasannya. Kalau sudah dibayar, pilih juga cara mengembalikan uangnya.',
      'Tamu tanpa meja: di Meja & kasir tekan Pesanan tanpa meja, isi nama atau tempat duduk, pilih menunya, lalu Simpan pesanan. Tiap pesanan punya nomor sendiri.',
      'Akhir hari: buka Rekap tetangga, lalu tekan Kirim rekap WA di tiap tetangga.',
    ],
    notes: [
      'Stok baru berkurang setelah pesanan diterima.',
      'Kartu merah berarti pesanan terlalu lama belum siap.',
      'Pesanan yang dihapus tetap terlihat di Rekap tetangga dengan alasan dan nama stafnya, tetapi tidak dihitung sebagai uang.',
      'Pakai Layar penuh untuk tablet di bar atau dapur.',
    ],
  },
  {
    id: 'game', group: 'Tiap hari', title: 'Game dan skor', icon: 'i-lucide-dices', to: '/pos/game',
    intro: 'Skor untuk peringkat. Tidak terhubung ke uang atau deposit.',
    steps: [
      'Pemain scan QR di meja, lalu memilih kursi dan mencatat tiap hand sendiri dari HP.',
      'Aturan Poin 108: susun ubin menghadap ke atas dalam satu atau dua baris, lalu tekan Foto ubin di Ketuk ubin dan foto dari atas. Jika hasilnya keliru, ubah ubinnya secara manual atau pilih Baca ulang satu ubin dengan AI bila tersedia. Periksa saran AI sebelum mengganti ubin.',
      'Kalau pemain butuh bantuan, buka gamenya di sini dan tekan Ada yang menang, Seri, atau Penalti.',
      'Hand bernilai sangat tinggi masuk ke tab Perlu disetujui. Cek ubinnya di meja, lalu Setujui atau Tolak.',
      'Salah input: buka tab Hand per member, pilih membernya, cari hand-nya, lalu tekan Hapus dan isi alasannya. Terlanjur terhapus? Tekan Pulihkan.',
      'Selesai main: tekan Selesaikan game.',
    ],
    notes: [
      'Tamu tanpa akun boleh main dengan mengisi nama, tapi tidak masuk peringkat.',
      'Poin ikut kursi. Kalau pemain pergi di tengah game lalu digantikan, semua poin kursinya (plus atau minus) pindah ke penggantinya. Kalau tidak ada pengganti, poin tetap milik yang pergi.',
      'Semua orang yang duduk di meja bisa mengeluarkan pemain lain, termasuk dealer. Namanya tercatat di Riwayat perubahan. Meja acara hanya bisa diatur staf.',
      'Gambar ubin hanya muncul untuk hand yang dicatat lewat Foto ubin atau Ketuk ubin.',
    ],
  },
  {
    id: 'member', group: 'Tiap hari', title: 'Member, deposit, dan poin', icon: 'i-lucide-users-round', roles: MONEY, to: '/pos/member',
    intro: 'Mendaftarkan member dan mengisi saldonya.',
    steps: [
      'Tekan Daftarkan member. PIN 6 angka diketik sendiri oleh tamu.',
      'Cari member lewat nama, nomor HP, atau kode kartu, lalu buka halamannya.',
      'Isi deposit: pilih nominal dan cara bayar, lalu terima uangnya.',
      'Jual paket jam main atau tukar poin dari halaman yang sama.',
    ],
    notes: [
      'Deposit dan paket jam adalah titipan tamu. Baru menjadi omzet setelah dipakai.',
      'Member lupa PIN: tekan Atur ulang PIN di halamannya.',
    ],
  },
  {
    id: 'acara', group: 'Tiap hari', title: 'Acara dan turnamen', icon: 'i-lucide-trophy', to: '/pos/acara',
    intro: 'Turnamen dengan undian meja, atau main bareng.',
    steps: [
      'Tekan Acara baru, isi tanggal, jumlah ronde, aturan, kuota, dan meja yang dipakai, lalu Simpan acara.',
      'Tekan Buka pendaftaran. Member bisa daftar dari HP, atau ditambahkan staf.',
      'Di hari acara, tekan Hadir untuk tiap pemain yang datang.',
      'Tekan Undi meja ronde 1. Setelah semua meja selesai, tekan Selesaikan ronde, lalu undi ronde berikutnya.',
      'Setelah ronde terakhir, tekan Tutup acara.',
    ],
    notes: ['Pemain yang hadir harus kelipatan 4.', 'Hadiah berupa uang, voucher, atau saldo ditolak sistem.'],
  },
  {
    id: 'peringkat', group: 'Tiap hari', title: 'Kelola peringkat', icon: 'i-lucide-medal', roles: OWNER, to: '/pos/peringkat',
    intro: 'Lihat poin tiap member, reset peringkat, dan hapus skor yang salah dari peringkat.',
    steps: [
      'Buka Game & acara, lalu Peringkat. Bisa juga dari tombol Kelola di kotak Peringkat malam ini di Beranda.',
      'Pilih Malam ini, Minggu ini, Bulan ini, atau Musim untuk melihat poin yang terkumpul tiap member.',
      'Reset malam ini: peringkat malam ini mulai dari 0 untuk semua member. Reset semua dari 0: semua peringkat mulai dari 0.',
      'Tombol Reset di baris member hanya mereset member itu. Tombol Riwayat menampilkan game-nya, dan Hapus mengeluarkan skor satu game dari peringkat.',
      'Semua perubahan tercatat di Riwayat perubahan. Tekan Batalkan kalau salah, skornya dihitung lagi.',
    ],
    notes: ['Data game dan hand tidak pernah dihapus, hanya tidak dihitung di peringkat.'],
  },
  {
    id: 'tutup', group: 'Tiap hari', title: 'Shift dan tutup kasir', icon: 'i-lucide-lock', roles: MONEY, to: '/pos/tutup',
    intro: 'Mencocokkan uang yang ada dengan catatan sistem.',
    steps: [
      'Awal kerja: hitung uang di laci, isi Modal laci, lalu tekan Buka shift.',
      'Akhir hari: pastikan tidak ada meja jalan dan tagihan yang belum dibayar.',
      'Isi Actual untuk tiap cara bayar, sesuai uang yang benar-benar ada. Tunai dihitung dari laci, QRIS dan transfer dilihat di aplikasi bank.',
      'Kalau ada selisih, tulis penyebabnya di Catatan.',
      'Tekan Tutup kasir, lalu Cetak laporannya.',
    ],
    notes: [
      'Ganti kasir di tengah hari: kasir lama membuka Ganti kasir di halaman ini dan menutup shiftnya, lalu kasir baru membuka shift sendiri.',
      'Setelah ditutup, transaksi hari itu terkunci. Hanya pemilik yang bisa menekan Buka kembali.',
    ],
  },

  // Uang
  {
    id: 'laporan', group: 'Uang', title: 'Melihat penjualan', icon: 'i-lucide-bar-chart-3', roles: MONEY, to: '/pos/laporan',
    intro: 'Omzet, cara bayar, jam ramai, dan pemakaian meja.',
    steps: [
      'Buka Laporan & keuangan, bagian Penjualan.',
      'Pilih hari, rentang tanggal, atau satu bulan di bagian atas.',
      'Lihat Rincian omzet untuk asal uangnya, dan Cara bayar untuk dicocokkan dengan bank.',
      'Peta jam ramai menunjukkan jam sepi yang cocok untuk happy hour.',
    ],
  },
  {
    id: 'biaya', group: 'Uang', title: 'Catat pengeluaran', icon: 'i-lucide-receipt', roles: MONEY, to: '/pos/laporan?bagian=catat',
    intro: 'Tiap kali uang usaha keluar, misalnya listrik, gaji, atau sabun.',
    steps: [
      'Buka Laporan & keuangan, lalu tekan Catat biaya.',
      'Pilih jenisnya, untuk biaya apa, jumlah, dan dibayar dari mana.',
      'Untuk Beban lain-lain, ketik nama biayanya, misalnya parkir.',
      'Tulis keterangan yang jelas, lalu tekan Simpan transaksi.',
    ],
    notes: ['Simpan nota aslinya.', 'Salah catat: pemilik menekan Hapus di daftar catatan di bawahnya. Masih bisa dipulihkan dari Yang dihapus.'],
  },
  {
    id: 'pembukuan', group: 'Uang', title: 'Untung rugi dan pembukuan', icon: 'i-lucide-book-open', roles: OWNER, to: '/pos/laporan?bagian=untung',
    intro: 'Penjualan dan deposit tercatat otomatis. Pemilik tinggal mencatat biaya dan membaca hasilnya.',
    steps: [
      'Buka Laporan & keuangan, lalu pilih bulannya.',
      'Untung rugi: kotak hijau berarti untung, merah berarti rugi.',
      'Uang masuk & keluar: isi laci dan bank di awal, yang masuk, yang keluar, dan sisanya.',
      'Untuk akuntan: neraca, jurnal, buku besar, dan daftar akun.',
      'Tekan Unduh Excel (CSV) kalau mau diolah sendiri.',
    ],
    notes: [
      'Untung terlihat lebih besar dari aslinya kalau gaji, sewa, dan listrik belum dicatat.',
      'Hapus catatan: hanya untuk yang diketik sendiri, yaitu biaya, modal, ambil uang, pindah kas, pendapatan lain, dan jurnal manual. Laporan langsung menyesuaikan.',
      'Penjualan dihapus lewat Batalkan tagihan, belanja lewat Menu & stok. Kalau harinya sudah ditutup, buka dulu di Tutup kasir.',
    ],
  },
  {
    id: 'cek', group: 'Uang', title: 'Perlu dicek', icon: 'i-lucide-shield-alert', roles: OWNER, to: '/pos/cek', feature: 'cek',
    intro: 'Daftar hal yang tidak biasa: diskon besar, pembatalan, dan selisih kas.',
    steps: [
      'Buka Laporan & keuangan, lalu tekan Perlu dicek di atas. Cukup tiap hari atau tiap minggu.',
      'Tanyakan ke staf yang namanya tercatat kalau ada yang janggal.',
      'Untuk pola skor yang janggal, pilih Wajar, abaikan atau Keluarkan dari peringkat.',
    ],
  },

  // Atur venue
  {
    id: 'harga', group: 'Atur venue', title: 'Harga, paket, dan happy hour', icon: 'i-lucide-tag', roles: OWNER, to: '/pos/harga',
    intro: 'Tiap kotak disimpan sendiri dengan tombol di bawahnya.',
    steps: [
      'Jenis meja: tarif per jam untuk hari kerja, akhir pekan, dan hari libur.',
      'Aturan hitung sewa bawaan: minimal 1 jam, lalu dihitung per menit. Main 40 menit ditagih 1 jam. Main 1 jam 29 menit ditagih 1 jam 29 menit.',
      'Paket meja: harga tetap untuk durasi tertentu. Pilih berlaku untuk meja apa.',
      'Happy hour: pilih hari, jam mulai dan selesai, lalu tarif murahnya.',
      'Hari libur: isi tanggal merah supaya tarif hari libur dipakai.',
    ],
    notes: ['Tidak dipakai lagi? Hilangkan centang Aktif, tidak perlu dihapus.'],
  },
  {
    id: 'menu', group: 'Atur venue', title: 'Menu dan stok', icon: 'i-lucide-boxes', roles: OWNER, to: '/pos/menu', feature: 'menu',
    intro: 'Daftar makanan dan minuman, beserta stoknya.',
    steps: [
      'Tekan Tambah produk, isi nama, kategori, dan harga jual.',
      'Belanja bahan: tekan Catat belanja. Stok bertambah dan HPP dihitung otomatis.',
      'Stok tidak cocok: tekan Koreksi dan tulis alasannya.',
      'Harga berubah: tekan Ganti harga, isi harga baru, lalu Simpan harga. Tagihan yang sudah terbuka tetap memakai harga lama.',
      'Habis mendadak: tekan Tandai habis. Kalau sudah ada, tekan Ada lagi.',
      'Salah catat belanja: buka Riwayat belanja, lalu tekan Batalkan. Stok dan uangnya dikembalikan.',
    ],
  },
  {
    id: 'tetangga', group: 'Atur venue', title: 'Titipan tetangga', icon: 'i-lucide-soup', roles: OWNER, to: '/pos/tetangga', feature: 'tetangga',
    intro: 'Makanan dari warung sekitar yang dijual lewat kasir.',
    steps: [
      'Tekan Tambah tetangga, isi nama, nomor WhatsApp, dan komisi untuk venue.',
      'Nomor WA belum ada atau berubah: tekan Isi nomor WA atau Ubah di kartu tetangga, lalu Simpan.',
      'Tambahkan makanannya di Harga & menu, bagian Menu & stok, tab Makanan tetangga.',
      'Pesanan dan rekap hariannya dikirim lewat WA dari Pesanan & dapur.',
      'Saat menyetor uangnya, tekan Catat setor.',
    ],
  },
  {
    id: 'loyalty', group: 'Atur venue', title: 'Poin, hadiah, dan tier', icon: 'i-lucide-gift', roles: OWNER, to: '/pos/loyalty',
    intro: 'Aturan deposit, poin belanja, dan hadiah tukar poin.',
    steps: [
      'Hadiah tukar poin: tekan Tambah, isi nama, jenis hadiah, dan poin yang dibutuhkan.',
      'Atur bonus deposit, poin per rupiah, dan batas tiap tier di bagian bawah, lalu simpan.',
    ],
    notes: ['Poin hanya dari belanja dan kehadiran, tidak dari menang main.'],
  },
  {
    id: 'staf', group: 'Atur venue', title: 'Akun staf', icon: 'i-lucide-user-cog', roles: OWNER, to: '/pos/staf',
    intro: 'Membuat akun, mengganti password, dan melihat riwayat shift.',
    steps: [
      'Di panel Peran & hak akses, tekan Peran. Untuk tiap menu, pilih Tidak bisa, Lihat saja, atau Kelola.',
      'Tekan Staf, isi nama, username, password, dan pilih perannya.',
      'Centang Supervisor untuk yang boleh menyetujui diskon besar dan pembatalan, lalu isi PIN persetujuannya.',
      'Staf berhenti: tekan Ubah, hilangkan centang Aktif. Riwayatnya tetap tersimpan.',
    ],
  },
  {
    id: 'pengaturan', group: 'Atur venue', title: 'Pengaturan', icon: 'i-lucide-settings', roles: OWNER, to: '/pos/pengaturan',
    intro: 'Semua yang bisa diatur ada di satu halaman kartu. Tekan kartunya, ubah, lalu simpan.',
    steps: [
      'Tempat usaha: nama, alamat, logo, meja, QR, jam buka, dan pajak.',
      'Uang & kasir: QRIS, struk, harga, dan menu yang tampil.',
      'Tamu & permainan: yang boleh dilakukan tamu, papan TV, dan hadiah. Untuk memilih atau menyusun aturan, buka menu Aturan main.',
      'Staf & keamanan: akun staf dan riwayat siapa melakukan apa.',
      'Tombol Nyala atau Mati langsung tersimpan. Isian lain perlu tombol Simpan.',
    ],
    notes: ['Papan TV: buka menu Papan TV di perangkat yang tersambung ke TV, lalu jadikan layar penuh.'],
  },
]

/** Topik yang boleh dilihat peran ini, tanpa fitur yang sedang dimatikan. */
export function guideFor(role: StaffRole, off: string[] = []): GuideTopic[] {
  return GUIDE.filter(t => (!t.roles || t.roles.includes(role)) && !(t.feature && off.includes(t.feature)))
}

export function searchGuide(topics: GuideTopic[], query: string): GuideTopic[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return topics.filter((t) => {
    const text = [t.title, t.intro, ...t.steps, ...(t.notes ?? [])].join(' ').toLowerCase()
    return words.every(w => text.includes(w))
  })
}

/** Topik untuk halaman yang sedang dibuka, dipakai tombol bantuan di atas layar. */
export function guideOf(topics: GuideTopic[], path: string): GuideTopic | undefined {
  const base = (t: GuideTopic): string => (t.match ?? t.to ?? '').split('?')[0]!
  return topics.find(t => base(t) && (base(t) === '/pos' ? path.replace(/\/$/, '') === '/pos' : path.startsWith(base(t))))
}
