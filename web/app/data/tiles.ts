import { FLOWERS, TYPES, WINDS, flowerNo, isFlower, isHonor, isSuit, isTerminal, tileLabel } from '~/utils/mahjong'

/** Isi Kamus Ubin (/kamus-ubin). Nilai hand tidak ditulis di sini: diambil dari mesin hitung. */
export type TileGroup = 'm' | 'p' | 's' | 'angin' | 'naga' | 'bunga' | 'joker'
export interface TileInfo {
  t: string
  slug: string
  group: TileGroup
  name: string
  en: string
  han: string
  /** Cara baca Mandarin (pinyin). */
  read: string
  copies: number
  /** Cara mengenali gambarnya. */
  look: string
  /** Perannya dalam permainan. */
  role: string
  tip: string
  sets: { name: string, tiles: string[] }[]
  /** Ubin yang sering tertukar, dan cara membedakannya. */
  alike: { t: string, why: string }[]
  /** Hand yang memakai ubin ini. */
  rule: string
  hands: number[]
}

export const GROUPS: { key: TileGroup, title: string, short: string, text: string }[] = [
  { key: 'm', title: 'Karakter', short: 'Karakter', text: 'Angka Mandarin dengan huruf 萬 (sepuluh ribu) merah di bawahnya.' },
  { key: 'p', title: 'Bulat', short: 'Bulat', text: 'Lingkaran, melambangkan keping uang. Jumlah lingkaran adalah angkanya.' },
  { key: 's', title: 'Bambu', short: 'Bambu', text: 'Batang bambu, melambangkan untaian uang. Angka 1 digambar sebagai burung.' },
  { key: 'angin', title: 'Angin', short: 'Angin', text: 'Empat arah mata angin. Tidak bisa dijadikan urutan.' },
  { key: 'naga', title: 'Naga', short: 'Naga', text: 'Merah, Hijau, dan Putih. Pong naga selalu bernilai.' },
  { key: 'bunga', title: 'Bunga dan musim', short: 'Bunga', text: 'Ubin bonus. Dibuka dan diganti begitu didapat.' },
  { key: 'joker', title: 'Joker', short: 'Joker', text: 'Hanya dipakai di Poin 108. Bisa menjadi ubin apa pun selain bunga.' },
]

const HAN = '一二三四五六七八九'
const PINYIN = ['yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ']
const EN = { m: 'Characters', p: 'Dots', s: 'Bamboo' }
const UNIT = { m: ['萬', 'wàn'], p: ['筒', 'tǒng'], s: ['條', 'tiáo'] } as const
const times = (t: string, n: number): string[] => Array.from({ length: n }, () => t)

const LOOK: Record<string, string> = {
  m1: 'Satu garis mendatar. Ubin karakter yang paling sederhana.',
  m2: 'Dua garis mendatar, yang bawah lebih panjang.',
  m3: 'Tiga garis mendatar. Garis tengahnya paling pendek.',
  m4: 'Kotak dengan dua goresan di dalamnya. Ingat: kotak punya empat sisi.',
  m5: 'Garis di atas dan di bawah, dihubungkan goresan bersudut di tengah.',
  m6: 'Titik dan garis di atas seperti topi, lalu dua kaki yang terbuka di bawah.',
  m7: 'Satu garis miring dipotong garis tegak yang membelok ke kanan. Seperti angka 7 yang dibalik.',
  m8: 'Dua goresan yang membuka ke bawah dan tidak saling menyentuh.',
  m9: 'Goresan melengkung dengan kait panjang di kanan bawah.',
  p1: 'Satu lingkaran besar di tengah, biasanya dihias seperti bunga atau koin.',
  p2: 'Dua lingkaran, satu di atas dan satu di bawah.',
  p3: 'Tiga lingkaran yang berbaris miring dari kiri atas ke kanan bawah.',
  p4: 'Empat lingkaran, satu di tiap sudut.',
  p5: 'Empat lingkaran di sudut dan satu di tengah, seperti angka lima di dadu.',
  p6: 'Enam lingkaran dalam dua kolom. Dua yang teratas berbeda warna dari empat di bawahnya.',
  p7: 'Tiga lingkaran miring di atas dan empat lingkaran di bawah.',
  p8: 'Delapan lingkaran dalam dua kolom, semuanya satu warna.',
  p9: 'Sembilan lingkaran, tiga baris berisi tiga.',
  s1: 'Seekor burung, bukan batang bambu. Di banyak set gambarnya merak atau burung pipit.',
  s2: 'Dua batang hijau, satu di atas dan satu di bawah.',
  s3: 'Satu batang di atas dan dua di bawah, membentuk segitiga.',
  s4: 'Empat batang hijau, dua di atas dan dua di bawah.',
  s5: 'Empat batang hijau di sudut dan satu batang merah di tengah.',
  s6: 'Enam batang hijau, dua baris berisi tiga.',
  s7: 'Satu batang merah di atas dan enam batang hijau di bawahnya.',
  s8: 'Delapan batang hijau. Di sebagian set disusun miring seperti huruf M dan W.',
  s9: 'Sembilan batang, tiga baris berisi tiga. Kolom tengahnya merah.',
  we: 'Huruf 東 dengan huruf E kecil (East).',
  ws: 'Huruf 南 dengan huruf S kecil (South).',
  ww: 'Huruf 西 dengan huruf W kecil (West).',
  wn: 'Huruf 北 dengan huruf N kecil (North).',
  dr: 'Huruf 中 berwarna merah: kotak yang ditembus garis tegak.',
  dg: 'Huruf 發 berwarna hijau. Satu-satunya huruf hijau di seluruh set.',
  dw: 'Bingkai biru kosong. Di sebagian set benar-benar polos.',
  f1: 'Huruf 春 berwarna merah dengan nomor 1.',
  f2: 'Huruf 夏 berwarna merah dengan nomor 2.',
  f3: 'Huruf 秋 berwarna merah dengan nomor 3.',
  f4: 'Huruf 冬 berwarna merah dengan nomor 4.',
  f5: 'Huruf 梅 berwarna hitam dengan nomor 1.',
  f6: 'Huruf 蘭 berwarna hitam dengan nomor 2.',
  f7: 'Huruf 菊 berwarna hitam dengan nomor 3.',
  f8: 'Huruf 竹 berwarna hitam dengan nomor 4.',
  jk: 'Huruf J besar dengan tulisan JOKER. Di sebagian set bergambar badut.',
}

const ALIKE: Record<string, [string, string][]> = {
  m1: [['m2', '1 punya satu garis, 2 punya dua garis.']],
  m2: [['m1', '2 punya dua garis, 1 hanya satu.'], ['m3', '3 punya satu garis pendek tambahan di tengah.']],
  m3: [['m2', '3 punya tiga garis, 2 hanya dua.']],
  m4: [['ww', 'Keduanya berbentuk kotak. Ubin 4 Karakter selalu punya 萬 merah di bawahnya.']],
  m5: [['m3', '5 punya goresan tegak yang menghubungkan garisnya, 3 tidak.']],
  m6: [['m8', '6 punya topi di atas dua kakinya, 8 tidak.']],
  m7: [['m9', 'Garis mendatar 7 miring dan kaitnya pendek. Kait 9 panjang dan melengkung.']],
  m8: [['m6', '8 hanya dua goresan, tanpa topi di atasnya.']],
  m9: [['m7', 'Kait 9 panjang dan melengkung, kait 7 lebih pendek.']],
  p2: [['s2', '2 Bulat berbentuk lingkaran, 2 Bambu berbentuk batang.']],
  p6: [['p8', '6 punya tiga baris dengan dua warna, 8 punya empat baris satu warna.']],
  p7: [['p8', '7 punya tiga lingkaran miring di atas, 8 rapi dua kolom.']],
  p8: [['p6', 'Hitung barisnya: 8 punya empat baris, 6 hanya tiga.'], ['p9', '9 punya tiga kolom, 8 hanya dua.']],
  p9: [['p8', '9 punya tiga kolom, 8 hanya dua.']],
  s1: [['f8', '1 Bambu adalah gambar burung dan bisa dipakai menyusun tangan. Bunga Bambu punya nomor dan hanya bonus.']],
  s4: [['s5', '5 punya batang merah di tengah, 4 kosong.']],
  s5: [['s4', '5 punya batang merah di tengah, 4 kosong.']],
  s6: [['s8', '6 punya tiga batang tiap baris, 8 punya empat.'], ['s9', '9 punya tiga baris dan kolom merah di tengah.']],
  s7: [['s6', '7 punya satu batang merah tambahan di atas.']],
  s8: [['s6', '8 punya empat batang tiap baris, 6 punya tiga.']],
  s9: [['s6', '9 punya tiga baris dan kolom merah, 6 hanya dua baris hijau.']],
  we: [['dr', 'Timur 東 berwarna hitam dan bercabang di bawah, Naga Merah 中 berwarna merah dan sederhana.']],
  ww: [['m4', 'Barat 西 tidak punya 萬 merah di bawahnya.']],
  dr: [['we', 'Naga Merah berwarna merah tanpa huruf Latin, Timur hitam dengan huruf E.']],
  dw: [['jk', 'Naga Putih hanya bingkai kosong. Joker selalu bertuliskan JOKER.']],
  f8: [['s1', 'Bunga Bambu punya huruf 竹 dan nomor 4. 1 Bambu adalah gambar burung.']],
  jk: [['dw', 'Joker bertuliskan JOKER, Naga Putih hanya bingkai kosong.']],
}

/** Peran ubin angka menurut posisinya. */
const NUMBER_ROLE: Record<number, [string, string]> = {
  1: ['Terminal, ujung paling bawah. Hanya bisa masuk ke satu urutan, 1-2-3, jadi lebih sulit dipakai.', 'Kalau sendirian di awal permainan, ini calon buangan. Simpan kalau kamu mengejar hand 1 dan 9.'],
  2: ['Bisa masuk ke dua urutan: 1-2-3 dan 2-3-4. Sudah termasuk angka tengah untuk hand Semua Angka 2–8.', 'Dengan 3 di sampingnya kamu menunggu 1 atau 4. Dengan 1, hanya menunggu 3.'],
  3: ['Bisa masuk ke tiga urutan. Ini kunci untuk melengkapi 1-2 yang menunggu di tepi.', 'Membuang 3 di akhir permainan cukup berisiko, karena banyak bentuk membutuhkannya.'],
  4: ['Angka tengah yang bisa masuk ke tiga urutan: 2-3-4, 3-4-5, dan 4-5-6.', 'Pasangan 4-5 menunggu 3 atau 6, sampai 8 ubin. Salah satu bentuk tunggu terbaik.'],
  5: ['Tepat di tengah dan paling mudah disambung. Bisa masuk ke tiga urutan ke kedua arah.', 'Jangan dibuang terlalu cepat. Lawan juga paling sering membutuhkannya.'],
  6: ['Angka tengah yang bisa masuk ke tiga urutan: 4-5-6, 5-6-7, dan 6-7-8.', 'Pasangan 5-6 menunggu 4 atau 7. Sama kuatnya dengan 4-5.'],
  7: ['Bisa masuk ke tiga urutan. Ini kunci untuk melengkapi 8-9 yang menunggu di tepi.', 'Membuang 7 di akhir permainan cukup berisiko, sama seperti 3.'],
  8: ['Bisa masuk ke dua urutan: 6-7-8 dan 7-8-9. Masih termasuk angka tengah untuk Semua Angka 2–8.', 'Dengan 7 di sampingnya kamu menunggu 6 atau 9. Dengan 9, hanya menunggu 7.'],
  9: ['Terminal, ujung paling atas. Hanya bisa masuk ke satu urutan, 7-8-9.', 'Kalau sendirian di awal permainan, ini calon buangan. Simpan kalau kamu mengejar hand 1 dan 9.'],
}

function chis(t: string): { name: string, tiles: string[] }[] {
  const [s, n] = [t.charAt(0), Number(t.charAt(1))]
  return [n - 2, n - 1, n].filter(a => a >= 1 && a <= 7).map(a => ({ name: 'Chi', tiles: [s + a, s + (a + 1), s + (a + 2)] }))
}

const same = (t: string): { name: string, tiles: string[] }[] => [
  { name: 'Pasangan', tiles: times(t, 2) }, { name: 'Pong', tiles: times(t, 3) }, { name: 'Kong', tiles: times(t, 4) },
]

/** Hand HK New 18 yang memakai ubin ini, dari yang paling khas. */
function handsOf(t: string): number[] {
  if (isFlower(t)) {
    return FLOWERS.indexOf(t as typeof FLOWERS[number]) < 4 ? [148, 150, 151, 152] : [147, 149, 151, 152]
  }
  if (isSuit(t)) {
    const n = Number(t.charAt(1))
    return [
      ...('s2 s3 s4 s6 s8'.includes(t) ? [110] : []),
      ...(isTerminal(t) ? [129, 128, 138, 139, 119, 115] : [120]),
      ...(n === 2 || n === 5 || n === 8 ? [122] : []),
      ...(t.startsWith('m') ? [112] : t.startsWith('s') ? [111] : [113]),
      103, 104, 133,
    ]
  }
  if (t === 'dr') {
    return [141, 106, 107, 112, 103, 114, 119]
  }
  if (t === 'dg') {
    return [142, 106, 107, 111, 110, 103, 114, 119]
  }
  if (t === 'dw') {
    return [143, 106, 107, 113, 103, 114, 119]
  }
  return [144, 145, 108, 117, 103, 114, 119]
}

const WIND = {
  we: ['東', 'dōng', 'East Wind'], ws: ['南', 'nán', 'South Wind'], ww: ['西', 'xī', 'West Wind'], wn: ['北', 'běi', 'North Wind'],
} as const
const WIND_ROLE = [
  'Angin milik dealer. Pong Timur bernilai untuk pemain di kursi Timur, dan untuk semua orang di putaran Timur.',
  'Angin milik pemain di kanan dealer. Bernilai untuk kursi Selatan, dan untuk semua orang di putaran Selatan.',
  'Angin milik pemain di seberang dealer. Bernilai untuk kursi Barat, dan untuk semua orang di putaran Barat.',
  'Angin milik pemain di kiri dealer. Bernilai untuk kursi Utara, dan untuk semua orang di putaran Utara.',
]
const DRAGON = {
  dr: ['中', 'zhōng', 'Red Dragon', 'Hurufnya berarti "tengah".'],
  dg: ['發', 'fā', 'Green Dragon', 'Hurufnya berarti "berkembang" atau "makmur". Satu-satunya honor yang boleh masuk hand Semua Hijau.'],
  dw: ['白', 'bái', 'White Dragon', 'Hurufnya berarti "putih" atau "polos", karena itu gambarnya kosong.'],
} as const
const FLOWER = [
  ['春', 'chūn', 'Spring'], ['夏', 'xià', 'Summer'], ['秋', 'qiū', 'Autumn'], ['冬', 'dōng', 'Winter'],
  ['梅', 'méi', 'Plum Blossom'], ['蘭', 'lán', 'Orchid'], ['菊', 'jú', 'Chrysanthemum'], ['竹', 'zhú', 'Bamboo (flower)'],
] as const

function info(t: string): TileInfo {
  const name = tileLabel(t)
  const base = {
    t, name, slug: name.toLowerCase().replaceAll(' ', '-'), look: LOOK[t] ?? '', rule: 'hk18', hands: handsOf(t),
    alike: (ALIKE[t] ?? []).map(([a, why]) => ({ t: a, why })), copies: 4,
  }
  if (t === 'jk') {
    return {
      ...base, group: 'joker', en: 'Joker', han: '百搭', read: 'bǎi dā', rule: 'orama108', hands: [25, 26, 27, 28, 29],
      role: 'Menggantikan ubin apa pun selain bunga. Hanya ada di Poin 108, empat ubin dalam satu set.',
      tip: 'Hampir selalu lebih baik disimpan. Tetapi tangan besar bernilai lebih kecil kalau memakai joker.',
      sets: [
        { name: 'Joker jadi 5 Bulat', tiles: ['p4', 'jk', 'p6'] },
        { name: 'Joker jadi Naga Merah', tiles: ['dr', 'dr', 'jk'] },
        { name: 'Pasangan Joker', tiles: ['jk', 'jk'] },
      ],
    }
  }
  if (isFlower(t)) {
    const i = FLOWERS.indexOf(t as typeof FLOWERS[number])
    const [han, read, en] = FLOWER[i]!
    const seat = ['Timur', 'Selatan', 'Barat', 'Utara'][flowerNo(t) - 1]
    const kind = i < 4 ? 'musim' : 'bunga'
    return {
      ...base, group: 'bunga', en, han, read, copies: 1,
      role: `Ubin bonus nomor ${flowerNo(t)}, milik pemain di kursi ${seat}. Tidak ikut menyusun tangan.`,
      tip: 'Begitu didapat, buka di depanmu dan ambil ubin pengganti dari ujung belakang tembok.',
      sets: [
        { name: i < 4 ? 'Satu set musim' : 'Satu set bunga', tiles: FLOWERS.slice(i < 4 ? 0 : 4, i < 4 ? 4 : 8) },
        { name: `Bunga kursi ${seat}`, tiles: [FLOWERS[i % 4]!, FLOWERS[(i % 4) + 4]!] },
      ],
      alike: base.alike.length ? base.alike : [{ t: FLOWERS[(i + 4) % 8]!, why: `Nomornya sama, tetapi ini ubin ${kind} dan yang itu ubin ${i < 4 ? 'bunga' : 'musim'}. Bedakan dari warna hurufnya.` }],
    }
  }
  if (isHonor(t)) {
    const w = WINDS.indexOf(t as typeof WINDS[number])
    if (w >= 0) {
      const [han, read, en] = WIND[t as keyof typeof WIND]
      return {
        ...base, group: 'angin', han, read, en, role: WIND_ROLE[w]!, sets: same(t),
        tip: 'Kalau bukan angin kursimu dan bukan angin putaran, sebaiknya dibuang di awal selagi masih aman.',
      }
    }
    const [han, read, en, arti] = DRAGON[t as keyof typeof DRAGON]
    return {
      ...base, group: 'naga', han, read, en, sets: same(t),
      role: `Pong ${name} selalu bernilai, di kursi mana pun kamu duduk. ${arti}`,
      tip: 'Sepasang naga layak disimpan. Kalau lawan membuang satu, langsung Pong.',
    }
  }
  const s = t.charAt(0) as 'm' | 'p' | 's'
  const n = Number(t.charAt(1))
  const [role, tip] = NUMBER_ROLE[n]!
  return {
    ...base, group: s, en: `${n} of ${EN[s]}`, han: HAN.charAt(n - 1) + UNIT[s][0], read: `${PINYIN[n - 1]} ${UNIT[s][1]}`,
    role, tip, sets: [...chis(t), ...same(t)],
  }
}

/** Semua jenis ubin: 34 ubin dasar, 8 bunga dan musim, dan joker. */
export const TILES: TileInfo[] = [...TYPES, ...FLOWERS, 'jk'].map(info)
export const tileBySlug = (slug: string): TileInfo | undefined => TILES.find(i => i.slug === slug)
export const tileByCode = (t: string): TileInfo | undefined => TILES.find(i => i.t === t)

/** Cari ubin dari nama Indonesia, Inggris, huruf, atau cara baca (tanpa tanda nada pun cocok). */
export function searchTiles(q: string, group: TileGroup | '' = ''): TileInfo[] {
  const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const words = plain(q).split(/\s+/).filter(Boolean)
  return TILES.filter((i) => {
    const text = plain(`${i.name} ${i.en} ${i.han} ${i.read} ${GROUPS.find(g => g.key === i.group)?.title ?? ''}`)
    return (!group || i.group === group) && words.every(w => text.includes(w))
  })
}
