-- Huhu Haha: skema database. Semua waktu disimpan sebagai epoch milidetik UTC.
-- Semua uang dalam rupiah bulat.
-- Tiga hal yang sengaja dipisah: skor permainan (hands), poin loyalty (loyalty_moves),
-- dan saldo deposit (deposit_moves). Skor tidak pernah menghasilkan poin atau saldo.
-- business_day = tanggal hari usaha (WIB, dipotong jam day_cutoff).

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('owner','kasir','floor')),
  phone TEXT NOT NULL DEFAULT '',
  supervisor INTEGER NOT NULL DEFAULT 0,
  pin_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  failed INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT NOT NULL UNIQUE,
  avatar TEXT NOT NULL DEFAULT 'chun',
  member_code TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  agreed_at INTEGER NOT NULL,
  blocked INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- Gantungan NFC berisi alamat /k/<code>. Kode ini bukan kunci masuk: PIN tetap diminta.
CREATE TABLE nfc_tags (
  code TEXT PRIMARY KEY,
  member_id INTEGER NOT NULL UNIQUE REFERENCES members(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE auth_tokens (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('member','staff')),
  ref_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Jenis meja menentukan tarif: hari kerja, akhir pekan, hari libur (per jam).
CREATE TABLE table_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'felt',
  rate_weekday INTEGER NOT NULL,
  rate_weekend INTEGER NOT NULL,
  rate_holiday INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE tables_ (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  type_id INTEGER NOT NULL DEFAULT 1 REFERENCES table_types(id),
  active INTEGER NOT NULL DEFAULT 1,
  needs_clean INTEGER NOT NULL DEFAULT 0,
  pos_x INTEGER NOT NULL DEFAULT 0,
  pos_y INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);

-- Paket: durasi tetap dengan harga tetap per jenis hari.
CREATE TABLE packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  price_weekday INTEGER NOT NULL,
  price_weekend INTEGER NOT NULL,
  price_holiday INTEGER NOT NULL,
  type_ids TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1
);
-- Happy hour: tarif per jam khusus di jam tertentu, tidak berlaku di hari libur.
CREATE TABLE happy_hours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  days TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  rates TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE holidays (day TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '');
CREATE TABLE discount_presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  pct REAL NOT NULL,
  stackable INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

-- mode: terbuka (dihitung saat selesai), jam (durasi dipesan di depan), paket.
-- pricing menyimpan salinan tarif saat meja dibuka, jadi perubahan harga tidak mengubah meja yang sedang jalan.
CREATE TABLE table_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id INTEGER NOT NULL REFERENCES tables_(id),
  label TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'terbuka' CHECK (mode IN ('terbuka','jam','paket')),
  planned_min INTEGER NOT NULL DEFAULT 0,
  package_id INTEGER REFERENCES packages(id),
  pricing TEXT NOT NULL DEFAULT '{}',
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  started_by INTEGER REFERENCES staff(id)
);
CREATE UNIQUE INDEX one_running_session ON table_sessions(table_id) WHERE ended_at IS NULL;

CREATE TABLE partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  commission_pct REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  cost INTEGER NOT NULL DEFAULT 0,
  partner_id INTEGER REFERENCES partners(id),
  stock INTEGER,
  low_stock INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  station TEXT NOT NULL DEFAULT 'bar' CHECK (station IN ('bar','dapur','tetangga')),
  options TEXT NOT NULL DEFAULT '[]',
  icon TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '',
  sold_out INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE menu_categories (
  name TEXT PRIMARY KEY,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL,
  reason TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);

CREATE TABLE purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL,
  unit_cost INTEGER NOT NULL,
  total INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('tunai','bank')),
  supplier TEXT NOT NULL DEFAULT '',
  business_day TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);

CREATE TABLE partner_settlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL REFERENCES partners(id),
  gross INTEGER NOT NULL,
  commission INTEGER NOT NULL,
  paid INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'tunai' CHECK (method IN ('tunai','bank')),
  business_day TEXT NOT NULL DEFAULT '',
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);

CREATE TABLE bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER UNIQUE REFERENCES table_sessions(id),
  member_id INTEGER REFERENCES members(id),
  label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','void')),
  table_amount INTEGER NOT NULL DEFAULT 0,
  table_minutes INTEGER NOT NULL DEFAULT 0,
  table_mode TEXT,
  table_type TEXT,
  table_hh INTEGER NOT NULL DEFAULT 0,
  table_lines TEXT NOT NULL DEFAULT '[]',
  guest_name TEXT NOT NULL DEFAULT '',
  self_amount INTEGER NOT NULL DEFAULT 0,
  other_amount INTEGER NOT NULL DEFAULT 0,
  partner_amount INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  method TEXT,
  cash_received INTEGER,
  opened_at INTEGER NOT NULL,
  paid_at INTEGER,
  business_day TEXT,
  staff_id INTEGER REFERENCES staff(id),
  void_reason TEXT
);
CREATE INDEX bills_day ON bills(status, business_day);

CREATE TABLE bill_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id INTEGER NOT NULL REFERENCES bills(id),
  product_id INTEGER REFERENCES products(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL,
  cost INTEGER NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL,
  partner_id INTEGER REFERENCES partners(id),
  commission_pct REAL NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  options TEXT NOT NULL DEFAULT '',
  station TEXT NOT NULL DEFAULT 'bar',
  source TEXT NOT NULL DEFAULT 'staf' CHECK (source IN ('staf','tamu')),
  -- menunggu: pesanan tamu dari HP, belum dikonfirmasi staf. baru, proses, siap, diantar: alur dapur dan bar.
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('menunggu','baru','proses','siap','diantar','ditolak')),
  voided INTEGER NOT NULL DEFAULT 0,
  settlement_id INTEGER REFERENCES partner_settlements(id),
  added_at INTEGER NOT NULL,
  ready_at INTEGER,
  served_at INTEGER
);
CREATE INDEX bill_items_bill ON bill_items(bill_id);

-- Potongan pada tagihan: diskon manual pemilik, diskon tier member, atau hadiah loyalty.
CREATE TABLE bill_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id INTEGER NOT NULL REFERENCES bills(id),
  kind TEXT NOT NULL CHECK (kind IN ('diskon','tier','reward','voucher')),
  label TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reward_id INTEGER,
  voucher_id INTEGER,
  points INTEGER NOT NULL DEFAULT 0,
  member_id INTEGER REFERENCES members(id),
  approved_by INTEGER REFERENCES staff(id)
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id INTEGER NOT NULL REFERENCES bills(id),
  method TEXT NOT NULL CHECK (method IN ('tunai','qris','transfer','edc','deposit','dp','jam')),
  amount INTEGER NOT NULL,
  fee INTEGER NOT NULL DEFAULT 0,
  member_id INTEGER REFERENCES members(id),
  cash_received INTEGER,
  minutes INTEGER NOT NULL DEFAULT 0,
  reservation_id INTEGER,
  shift_id INTEGER,
  business_day TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id),
  voided INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
);
CREATE INDEX payments_day ON payments(business_day);
CREATE INDEX payments_member ON payments(member_id);

-- Saldo deposit = SUM(amount). Hanya untuk membayar Huhu Haha.
-- Tidak ada jenis "transfer" antarmember, dan memang tidak boleh ada.
CREATE TABLE deposit_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  kind TEXT NOT NULL CHECK (kind IN ('topup','bonus','bayar','refund','batal')),
  amount INTEGER NOT NULL,
  method TEXT CHECK (method IN ('tunai','qris','bank','transfer','edc')),
  fee INTEGER NOT NULL DEFAULT 0,
  bill_id INTEGER REFERENCES bills(id),
  note TEXT NOT NULL DEFAULT '',
  business_day TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);
CREATE INDEX deposit_member ON deposit_moves(member_id);

-- Poin loyalty dari belanja. Tidak bisa ditukar uang atau saldo, tidak bisa dipindah.
CREATE TABLE loyalty_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  kind TEXT NOT NULL CHECK (kind IN ('belanja','datang','jam','game','tukar','batal','koreksi')),
  points INTEGER NOT NULL,
  bill_id INTEGER REFERENCES bills(id),
  note TEXT NOT NULL DEFAULT '',
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);
CREATE INDEX loyalty_member ON loyalty_moves(member_id);

CREATE TABLE rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  points INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('potongan','produk','jam')),
  value INTEGER NOT NULL DEFAULT 0,
  product_id INTEGER REFERENCES products(id),
  minutes INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

-- Voucher: hasil tukar poin atau pemberian staf. Dipakai sekali di kasir. Tidak bisa diuangkan.
CREATE TABLE vouchers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  member_id INTEGER REFERENCES members(id),
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('potongan','produk','jam')),
  value INTEGER NOT NULL DEFAULT 0,
  product_id INTEGER REFERENCES products(id),
  minutes INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'tukar' CHECK (source IN ('tukar','staf')),
  points INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','dipakai','batal')),
  expires_at INTEGER,
  bill_id INTEGER REFERENCES bills(id),
  staff_id INTEGER REFERENCES staff(id),
  created_at INTEGER NOT NULL,
  used_at INTEGER
);

-- Paket jam main prabayar. Saldo menit = SUM(minutes), nilai = SUM(value).
CREATE TABLE hour_packs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  price INTEGER NOT NULL,
  bonus_points INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE hour_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  kind TEXT NOT NULL CHECK (kind IN ('beli','pakai','batal','koreksi','voucher')),
  minutes INTEGER NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  pack_id INTEGER,
  bill_id INTEGER REFERENCES bills(id),
  note TEXT NOT NULL DEFAULT '',
  business_day TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);
CREATE INDEX hour_member ON hour_moves(member_id);

-- Shift kasir: modal laci di awal, hitung uang di akhir.
CREATE TABLE shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff(id),
  opened_at INTEGER NOT NULL,
  opening_cash INTEGER NOT NULL,
  closed_at INTEGER,
  expected_cash INTEGER,
  counted_cash INTEGER,
  closed_by INTEGER REFERENCES staff(id),
  note TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX one_open_shift ON shifts(staff_id) WHERE closed_at IS NULL;

CREATE TABLE attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff(id),
  business_day TEXT NOT NULL,
  clock_in INTEGER NOT NULL,
  clock_out INTEGER
);

-- Panggilan dari HP tamu: panggil staf atau minta tagihan.
CREATE TABLE table_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id INTEGER NOT NULL REFERENCES tables_(id),
  kind TEXT NOT NULL CHECK (kind IN ('staf','tagihan')),
  note TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  done_at INTEGER,
  done_by INTEGER REFERENCES staff(id)
);

CREATE TABLE queue_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  pax INTEGER NOT NULL DEFAULT 4,
  type_id INTEGER REFERENCES table_types(id),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu','dipanggil','duduk','batal')),
  table_id INTEGER REFERENCES tables_(id),
  business_day TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  called_at INTEGER,
  done_at INTEGER
);

-- Pembukuan double-entry.
CREATE TABLE accounts (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('aset','kewajiban','modal','pendapatan','beban')),
  system INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE journals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_day TEXT NOT NULL,
  ref_type TEXT NOT NULL,
  ref_id INTEGER,
  memo TEXT NOT NULL DEFAULT '',
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);
CREATE INDEX journals_day ON journals(business_day);
CREATE TABLE journal_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  journal_id INTEGER NOT NULL REFERENCES journals(id),
  account TEXT NOT NULL REFERENCES accounts(code),
  debit INTEGER NOT NULL DEFAULT 0,
  credit INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX journal_lines_acc ON journal_lines(account);
CREATE INDEX journal_lines_j ON journal_lines(journal_id);

CREATE TABLE day_closes (
  day TEXT PRIMARY KEY,
  cash_system INTEGER NOT NULL,
  cash_counted INTEGER NOT NULL,
  qris_system INTEGER NOT NULL,
  qris_counted INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  closed INTEGER NOT NULL DEFAULT 1,
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);

CREATE TABLE reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id INTEGER REFERENCES tables_(id),
  member_id INTEGER REFERENCES members(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  start_at INTEGER NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 120,
  pax INTEGER NOT NULL DEFAULT 4,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','datang','batal','tidak_datang')),
  dp_amount INTEGER NOT NULL DEFAULT 0,
  dp_method TEXT,
  dp_day TEXT,
  dp_status TEXT NOT NULL DEFAULT 'tidak' CHECK (dp_status IN ('tidak','dibayar','dipakai','hangus','dikembalikan')),
  staff_id INTEGER REFERENCES staff(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX reservations_start ON reservations(start_at);

-- Permainan. Tidak ada kolom uang di sini, dan memang tidak boleh ada.
-- Satu game = satu kelompok pemain di satu meja dengan satu aturan. Kursi 0..3 tetap; dealer berpindah tiap hand.
CREATE TABLE games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id INTEGER REFERENCES tables_(id),
  session_id INTEGER REFERENCES table_sessions(id),
  event_id INTEGER,
  event_round INTEGER,
  ruleset TEXT NOT NULL DEFAULT 'orama108',
  status TEXT NOT NULL DEFAULT 'main' CHECK (status IN ('main','selesai','batal')),
  first_dealer INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE UNIQUE INDEX one_game_per_table ON games(table_id) WHERE status='main' AND table_id IS NOT NULL;
CREATE INDEX games_time ON games(started_at);

CREATE TABLE game_seats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id),
  seat INTEGER NOT NULL CHECK (seat BETWEEN 0 AND 3),
  member_id INTEGER REFERENCES members(id),
  guest_name TEXT,
  joined_at INTEGER NOT NULL,
  left_at INTEGER
);
CREATE UNIQUE INDEX one_seat_live ON game_seats(game_id, seat) WHERE left_at IS NULL;
CREATE UNIQUE INDEX one_member_live ON game_seats(member_id) WHERE left_at IS NULL AND member_id IS NOT NULL;

-- kind: menang, seri, kong, penalti, manual (skor bebas). status tunda = hand besar menunggu cek staf.
CREATE TABLE hands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id),
  no INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('menang','seri','kong','penalti','manual')),
  round_wind INTEGER NOT NULL DEFAULT 0,
  dealer INTEGER NOT NULL DEFAULT 0,
  winner INTEGER,
  from_seat INTEGER,
  faan INTEGER NOT NULL DEFAULT 0,
  detail TEXT NOT NULL DEFAULT '{}',
  scores TEXT NOT NULL DEFAULT '[0,0,0,0]',
  status TEXT NOT NULL DEFAULT 'final' CHECK (status IN ('final','tunda','batal')),
  recorded_by_member INTEGER REFERENCES members(id),
  recorded_by_staff INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL,
  edited_at INTEGER
);
CREATE INDEX hands_game ON hands(game_id);
-- Skor per member per hand, untuk peringkat. Tamu tidak masuk.
CREATE TABLE hand_scores (
  hand_id INTEGER NOT NULL REFERENCES hands(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  seat INTEGER NOT NULL,
  points INTEGER NOT NULL,
  won INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hand_id, seat)
);
CREATE INDEX hand_scores_member ON hand_scores(member_id);

CREATE TABLE game_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id),
  text TEXT NOT NULL,
  member_id INTEGER REFERENCES members(id),
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL
);

-- Perlu dicek: pola main yang tidak biasa. Belum tentu ada yang salah.
CREATE TABLE checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  member_id INTEGER REFERENCES members(id),
  ref_id INTEGER,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','abaikan','keluarkan')),
  created_at INTEGER NOT NULL,
  decided_by INTEGER REFERENCES staff(id),
  decided_at INTEGER
);
-- Member yang dikeluarkan dari peringkat satu musim (keputusan pemilik setelah dicek).
CREATE TABLE rank_exclusions (
  member_id INTEGER NOT NULL REFERENCES members(id),
  season TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  staff_id INTEGER REFERENCES staff(id),
  at INTEGER NOT NULL,
  PRIMARY KEY (member_id, season)
);

-- Acara: turnamen dan main bareng komunitas. Hadiah tidak boleh bernilai uang.
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('turnamen','komunitas')),
  name TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ruleset TEXT NOT NULL DEFAULT 'orama108',
  rounds INTEGER NOT NULL DEFAULT 3,
  hands_per_round INTEGER NOT NULL DEFAULT 8,
  max_players INTEGER NOT NULL DEFAULT 16,
  table_ids TEXT NOT NULL DEFAULT '[]',
  prize TEXT NOT NULL DEFAULT '',
  public_signup INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'daftar' CHECK (status IN ('draf','daftar','main','selesai')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE event_players (
  event_id INTEGER NOT NULL REFERENCES events(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  status TEXT NOT NULL DEFAULT 'daftar' CHECK (status IN ('daftar','hadir','batal')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, member_id)
);
CREATE TABLE event_rounds (
  event_id INTEGER NOT NULL REFERENCES events(id),
  no INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'main' CHECK (status IN ('main','selesai')),
  started_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, no)
);

CREATE TABLE season_awards (
  season TEXT NOT NULL,
  rank INTEGER NOT NULL,
  member_id INTEGER NOT NULL REFERENCES members(id),
  points INTEGER NOT NULL,
  rounds INTEGER NOT NULL,
  prize TEXT NOT NULL,
  awarded_at INTEGER NOT NULL,
  staff_id INTEGER REFERENCES staff(id),
  PRIMARY KEY (season, rank)
);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER REFERENCES staff(id),
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL
);

INSERT INTO settings(key,value) VALUES
 ('venue_name','Huhuhaha Mahjong House'),('venue_tagline','Mahjong, wedang, dan teman lama'),('venue_address',''),('venue_logo',''),('venue_whatsapp',''),
 ('bill_block','15'),('min_rent_min','60'),('grace_min','5'),('alarm_min','10'),('tax_pct','0'),
 ('max_discount_pct','50'),('kasir_discount_pct','10'),
 ('game_ruleset','orama108'),('big_hand_faan','30'),('min_games_season','10'),('beginner_max','30'),
 ('check_min_hands','40'),('check_win_pct','45'),
 ('prize_1','Trofi Juara Musim'),('prize_2','Medali perak dan kaus Huhu Haha'),('prize_3','Medali perunggu'),
 ('qris_image',''),
 ('day_cutoff','4'),('open_hours','14'),('receipt_footer','Terima kasih. Tempat ini untuk bermain tanpa taruhan.'),('receipt_width','58'),
 ('print_kitchen','0'),('receipt_copies','1'),
 ('qris_mdr_pct','0.3'),('qris_mdr_free_upto','500000'),('edc_fee_pct','1'),
 ('deposit_max','2000000'),('deposit_min_topup','50000'),('deposit_bonus_from','500000'),('deposit_bonus_pct','10'),
 ('points_per_rp','10000'),('points_on_partner','0'),('points_visit','2'),('points_per_hour','1'),('points_per_game','0'),
 ('tier_window_days','90'),('tier_silver_spend','1000000'),('tier_gold_spend','3000000'),
 ('tier_silver_disc','5'),('tier_gold_disc','10'),
 ('guest_order','1'),('kitchen_late_min','15'),('queue_public','0'),('reserve_dp','50000');

INSERT INTO accounts(code,name,type,system) VALUES
 ('1-100','Kas tunai','aset',1),('1-110','Bank (QRIS dan transfer)','aset',1),('1-200','Persediaan minuman','aset',1),
 ('2-100','Utang ke tetangga','kewajiban',1),('2-200','Deposit member','kewajiban',1),('2-300','Pajak daerah terutang','kewajiban',1),
 ('2-400','DP reservasi','kewajiban',1),('2-500','Paket jam main prabayar','kewajiban',1),
 ('3-100','Modal pemilik','modal',1),('3-200','Prive pemilik','modal',1),
 ('4-100','Pendapatan sewa meja','pendapatan',1),('4-200','Penjualan minuman','pendapatan',1),
 ('4-300','Komisi makanan tetangga','pendapatan',1),('4-400','Pendapatan lain-lain','pendapatan',1),
 ('4-900','Diskon penjualan','pendapatan',1),
 ('5-100','HPP minuman','beban',1),('5-200','Selisih dan buangan persediaan','beban',1),
 ('6-100','Gaji dan upah','beban',0),('6-200','Sewa tempat','beban',0),('6-300','Listrik dan air','beban',0),
 ('6-400','Internet dan langganan','beban',0),('6-500','Perlengkapan dan kebersihan','beban',0),
 ('6-600','Perawatan meja dan AC','beban',0),('6-700','Promosi dan loyalty','beban',1),
 ('6-800','Biaya QRIS dan bank','beban',1),('6-850','BPJS dan tunjangan','beban',0),
 ('6-900','Beban lain-lain','beban',0),('6-950','Selisih kas','beban',1);

INSERT INTO table_types(name,color,rate_weekday,rate_weekend,rate_holiday,sort) VALUES
 ('Regular','felt',50000,60000,60000,1),('VIP','gold',70000,85000,85000,2);
INSERT INTO tables_(name,code,type_id,sort,pos_x,pos_y) VALUES
 ('Meja 1','m1-k7q2',1,1,0,0),('Meja 2','m2-p4x9',1,2,1,0),('Meja 3','m3-t8d3',1,3,2,0),('Meja 4','m4-h2v6',1,4,0,1),
 ('Meja 5','m5-w9c4',1,5,1,1),('Meja 6','m6-n3j8',2,6,0,2),('Meja 7','m7-r6f5',2,7,1,2);
INSERT INTO packages(name,minutes,price_weekday,price_weekend,price_holiday,type_ids) VALUES
 ('Paket 3 jam',180,130000,160000,160000,'[1]'),('Paket VIP 3 jam',180,190000,230000,230000,'[2]');
INSERT INTO happy_hours(name,days,start_min,end_min,rates) VALUES
 ('Happy hour siang','[1,2,3,4,5]',780,1020,'{"1":40000,"2":55000}');
INSERT INTO holidays(day,name) VALUES ('2026-12-25','Natal'),('2027-01-01','Tahun Baru'),('2027-02-06','Imlek');
INSERT INTO discount_presets(name,pct,stackable) VALUES ('Ulang tahun member',10,0),('Pelajar',10,0),('Teman pemilik',20,0);
INSERT INTO hour_packs(name,minutes,price,bonus_points) VALUES ('10 jam main',600,450000,20),('25 jam main',1500,1050000,60);
INSERT INTO menu_categories(name,sort) VALUES ('Hangat',1),('Dingin',2),('Camilan',3),('Bakso',4),('Nasi goreng',5),('Kebab',6),('Sate',7);

INSERT INTO partners(name,phone,commission_pct) VALUES
 ('Bakso Mas Apit','',10),('Ajo Nasgor','',10),('Kebab','',10),('Sate Kacang','',10);

-- Harga contoh. Ganti dengan harga asli di menu Menu dan stok.
-- Stok awal 0: isi lewat Catat belanja supaya persediaan tercatat di pembukuan.
INSERT INTO products(name,category,price,cost,stock,low_stock,station,description,icon,options,sort) VALUES
 ('Wedang jahe','Hangat',12000,4000,0,8,'bar','Jahe merah bakar, gula aren, serai.','jahe','[{"name":"Gula","required":1,"choices":[{"name":"Normal"},{"name":"Sedikit"},{"name":"Tanpa gula"}]}]',1),
 ('Jahe susu','Hangat',15000,5500,0,8,'bar','Jahe merah dan susu kental manis.','jahe','[{"name":"Suhu","required":1,"choices":[{"name":"Panas"},{"name":"Es","price":2000}]}]',2),
 ('Wedang uwuh','Hangat',14000,5000,0,6,'bar','Rempah kayu secang, cengkih, kayu manis.','rempah','[]',3),
 ('Jamu kunyit asam','Hangat',13000,4500,0,6,'bar','Kunyit, asam jawa, gula aren.','jamu','[{"name":"Suhu","required":1,"choices":[{"name":"Hangat"},{"name":"Dingin"}]}]',4),
 ('Teh tarik','Hangat',12000,4000,0,8,'bar','Teh hitam dan susu, ditarik.','teh','[{"name":"Suhu","required":1,"choices":[{"name":"Panas"},{"name":"Es","price":2000}]},{"name":"Manis","required":1,"choices":[{"name":"Normal"},{"name":"Kurang manis"}]}]',5),
 ('Es teh','Dingin',8000,2000,0,15,'bar','Teh melati.','teh','[{"name":"Manis","required":1,"choices":[{"name":"Manis"},{"name":"Tawar"}]}]',1),
 ('Es kopi susu','Dingin',16000,6000,0,8,'bar','Espresso, susu segar, gula aren.','kopi','[{"name":"Gula aren","required":1,"choices":[{"name":"Normal"},{"name":"Sedikit"}]},{"name":"Tambahan","multi":1,"choices":[{"name":"Shot espresso","price":5000}]}]',2),
 ('Es jeruk','Dingin',12000,4500,0,8,'bar','Jeruk peras.','jeruk','[]',3),
 ('Air mineral','Dingin',6000,2500,0,12,'bar','Botol 600 ml.','air','[]',4),
 ('Kacang kulit','Camilan',10000,4000,0,6,'bar','Kacang rebus kulit, sepiring.','camilan','[]',1),
 ('Pisang goreng','Camilan',15000,5000,0,6,'dapur','Lima potong, taburan gula aren.','camilan','[]',2);
INSERT INTO products(name,category,price,partner_id,station,icon,sort,options) VALUES
 ('Bakso urat','Bakso',20000,1,'tetangga','bakso',1,'[{"name":"Pedas","required":1,"choices":[{"name":"Tidak pedas"},{"name":"Pedas"}]}]'),('Mie ayam bakso','Bakso',22000,1,'tetangga','bakso',2,'[]'),
 ('Nasi goreng ayam','Nasi goreng',20000,2,'tetangga','nasi',1,'[{"name":"Pedas","required":1,"choices":[{"name":"Tidak pedas"},{"name":"Sedang"},{"name":"Pedas"}]}]'),('Nasi goreng telur','Nasi goreng',18000,2,'tetangga','nasi',2,'[]'),
 ('Kebab ayam','Kebab',18000,3,'tetangga','kebab',1,'[]'),('Kebab daging','Kebab',22000,3,'tetangga','kebab',2,'[]'),
 ('Sate ayam 10 tusuk','Sate',25000,4,'tetangga','sate',1,'[]'),('Lontong sate','Sate',28000,4,'tetangga','sate',2,'[]');

INSERT INTO rewards(name,points,kind,value,product_id,minutes) VALUES
 ('Gratis wedang jahe',15,'produk',0,1,0),
 ('Gratis es kopi susu',20,'produk',0,7,0),
 ('Gratis 1 jam main',60,'jam',0,NULL,60),
 ('Potongan tagihan Rp40.000',80,'potongan',40000,NULL,0);
