<script setup lang="ts">
import defaultLogo from '~/assets/logo.webp'
import { jam, seasonLabel, tanggal } from '~/utils/format'
import { RULESETS } from '~/utils/mahjong'
import { downloadPng, qrCardUrl, qrFileName, tableUrl } from '~/utils/qr-card'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface VenueTable { id?: number, name: string, code?: string, type_id: number, active?: boolean | number, pos_x: number | null, pos_y: number | null }
interface TableType { id: number, name: string }
interface AuditRow { id: number, action: string, detail: string, staff_name: string | null, occurred_at: string }

const AUDIT: Record<string, string> = {
  batal_ronde: 'Batal ronde', batal_bayar_duluan: 'Batal bayar duluan', batal_tagihan: 'Batal tagihan', buka_hari: 'Buka kembali hari', daftar_member_kasir: 'Daftar member', diskon: 'Diskon',
  hubungkan_nfc: 'Hubungkan NFC', isi_deposit: 'Isi deposit', item_manual: 'Item manual', jurnal_manual: 'Jurnal manual', koreksi_poin: 'Koreksi poin',
  kurangi_item: 'Kurangi item', pindah_meja: 'Pindah meja', refund_deposit: 'Pengembalian deposit', reset_pin_member: 'Atur ulang PIN member',
  setor_tetangga: 'Setor tetangga', tetapkan_juara: 'Tetapkan juara', transaksi_kas: 'Transaksi kas', tutup_hari: 'Tutup kasir', ubah_meja: 'Ubah meja', ubah_pengaturan: 'Ubah pengaturan',
}
type Topic = 'profil' | 'fitur' | 'meja' | 'qr' | 'bayar' | 'struk' | 'jam' | 'tamu' | 'tv' | 'skor' | 'log'
interface Card { to: string, label: string, note: string, icon: string, now?: string, warn?: boolean }

/** Nama tab lama, supaya tautan yang sudah tersimpan tetap terbuka. */
const OLD_TABS: Record<string, Topic> = { venue: 'profil', usaha: 'struk' }

function quarterKey(ms: number): string {
  const d = new Date(ms + 7 * 3600e3)
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`
}
const prevSeason = (() => {
  const [y, q] = quarterKey(Date.now()).split('-Q').map(Number) as [number, number]
  return q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`
})()

const route = useRoute()
const { post } = useApi()
const err = ref('')
const { data: s, reload: reloadSettings } = usePoll<Record<string, string>>('/pos/settings', 0)

const topic = (id: Topic, label: string, note: string, icon: string, o: Partial<Card> = {}): Card => ({ to: `/pos/pengaturan?tab=${id}`, label, note, icon, ...o })
/** Halaman depan: satu kartu per hal yang bisa diatur, dengan isinya saat ini. */
const groups = computed<{ title: string, tone: string, cards: Card[] }[]>(() => {
  const v = s.value ?? {}
  return [
    {
      title: 'Tempat usaha',
      tone: 'bg-felt text-tile',
      cards: [
        topic('profil', 'Nama, alamat & logo', 'Yang dilihat tamu di HP, struk, dan TV', 'i-lucide-store', v.venue_address && v.venue_whatsapp ? { now: v.venue_name } : { now: 'Alamat atau WhatsApp belum diisi', warn: true }),
        topic('meja', 'Meja & denah', 'Tambah meja dan atur letaknya', 'i-lucide-grid-2x2'),
        topic('qr', 'Cetak QR meja', 'Ditempel di meja untuk discan tamu', 'i-lucide-qr-code'),
        topic('jam', 'Jam buka & pajak', 'Kapan hari berganti dan persen pajak', 'i-lucide-clock', { now: `Hari berganti jam ${String(v.day_cutoff ?? 4).padStart(2, '0')}.00` }),
      ],
    },
    {
      title: 'Uang & kasir',
      tone: 'bg-gold text-ink',
      cards: [
        topic('bayar', 'QRIS & potongan bank', 'Gambar QRIS, biaya bank, dan uang muka', 'i-lucide-wallet', v.qris_image ? { now: 'Gambar QRIS terpasang' } : { now: 'Gambar QRIS belum dipasang', warn: true }),
        topic('struk', 'Struk & printer', 'Tulisan struk dan ukuran kertas', 'i-lucide-printer', { now: `Kertas ${v.receipt_width ?? 58} mm` }),
        { to: '/pos/harga', label: 'Harga & paket', note: 'Tarif meja, happy hour, hari libur', icon: 'i-lucide-tag' },
        topic('fitur', 'Menu yang tampil', 'Nyalakan atau sembunyikan menu kasir', 'i-lucide-toggle-right'),
      ],
    },
    {
      title: 'Tamu & permainan',
      tone: 'bg-blue-dot text-white',
      cards: [
        topic('tamu', 'Yang boleh dilakukan tamu', 'Mulai meja dan pesan dari HP sendiri', 'i-lucide-smartphone', { now: `Mulai meja sendiri: ${Number(v.guest_start) === 1 ? 'boleh' : 'tidak'}` }),
        topic('tv', 'Papan TV', 'Seberapa cepat tampilan TV berganti', 'i-lucide-tv', { now: `Berganti tiap ${v.tv_seconds ?? 15} detik` }),
        topic('skor', 'Aturan main & juara', 'Cara hitung skor dan hadiah musim', 'i-lucide-trophy', { now: RULESETS[v.game_ruleset ?? '']?.name }),
        { to: '/pos/loyalty', label: 'Poin, hadiah & voucher', note: 'Bonus deposit, poin, dan tingkat member', icon: 'i-lucide-gift' },
      ],
    },
    {
      title: 'Staf & keamanan',
      tone: 'bg-cinnabar text-white',
      cards: [
        { to: '/pos/staf', label: 'Akun staf', note: 'Tambah kasir, ganti password, PIN', icon: 'i-lucide-user-cog' },
        topic('log', 'Riwayat aktivitas', 'Siapa melakukan apa, dan kapan', 'i-lucide-history'),
      ],
    },
  ]
})
const cards = computed(() => groups.value.flatMap(g => g.cards))
const current = computed(() => {
  const q = String(route.query.tab ?? '')
  return q ? cards.value.find(c => c.to === `/pos/pengaturan?tab=${OLD_TABS[q] ?? q}`) : undefined
})
const tab = computed(() => (current.value?.to.split('tab=')[1] ?? '') as Topic | '')
watch(tab, () => {
  err.value = ''
})
const HOURS = Array.from({ length: 13 }, (_, h) => [h, `Jam ${String(h).padStart(2, '0')}.00`] as const)
const { all: allRules, reload: reloadRules } = useRules()
const RULES = computed(() => allRules.value.map(r => [r.key, r.name] as const))

const { data: board } = usePoll<{ tables: { id: number, name: string, code: string }[] }>(() => (tab.value === 'qr' ? '/pos/tables' : ''), 0)
const { data: admin, reload: reloadAdmin } = usePoll<{ tables: VenueTable[], types: TableType[] }>(() => (tab.value === 'meja' ? '/pos/tables/admin' : ''), 0)
const { data: audit } = usePoll<AuditRow[]>(() => (tab.value === 'log' ? '/pos/audit' : ''), 0)

async function act(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  try {
    await fn()
    return true
  }
  catch (e) {
    err.value = (e as Error).message
    return false
  }
}

/* Logo dan QRIS: diperkecil di browser lalu disimpan sebagai data URI, sama dengan versi lama. */
const logo = ref('')
const qris = ref('')
watch(s, (v) => {
  logo.value = v?.venue_logo ?? ''
  qris.value = v?.qris_image ?? ''
}, { immediate: true })
function shrink(e: Event, max: number, byWidth: boolean, type: string, q: number, done: (url: string) => void): void {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) {
    return
  }
  const im = new Image()
  im.onload = () => {
    const k = Math.min(1, max / (byWidth ? im.width : Math.max(im.width, im.height)))
    const c = document.createElement('canvas')
    c.width = Math.round(im.width * k)
    c.height = Math.round(im.height * k)
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height)
    done(c.toDataURL(type, q))
  }
  im.src = URL.createObjectURL(file)
}
const saveSetting = (body: Record<string, string>) => act(async () => {
  await post('/pos/settings', body)
  await reloadSettings()
})

/* Meja dan denah */
const edit = ref<VenueTable | null>(null)
const moving = ref<VenueTable | null>(null)
const typeName = (id: number) => admin.value?.types.find(x => x.id === id)?.name
const rows = computed(() => Math.max(2, ...(admin.value?.tables ?? []).map(t => (t.pos_y || 0) + 2)))
const at = (x: number, y: number) => admin.value?.tables.find(t => t.active && t.pos_x === x && t.pos_y === y)
const isActive = (t: VenueTable) => t.active !== 0 && t.active !== false
async function place(x: number, y: number): Promise<void> {
  const t = moving.value!
  moving.value = null
  if (await act(() => post('/pos/tables/admin', { ...t, pos_x: x, pos_y: y, active: isActive(t) }))) {
    await reloadAdmin()
  }
}
async function saveTable(): Promise<void> {
  const t = edit.value!
  if (await act(() => post('/pos/tables/admin', { ...t, active: isActive(t) }))) {
    edit.value = null
    await reloadAdmin()
  }
}

/* Juara musim */
const awardMsg = ref('')
async function award(): Promise<void> {
  awardMsg.value = ''
  try {
    await post(`/pos/seasons/${prevSeason}/award`)
    awardMsg.value = 'Juara musim ditetapkan.'
  }
  catch (e) {
    awardMsg.value = (e as Error).message
  }
}

/* QR meja: kartu berbingkai, bisa diunduh satu per satu atau sekaligus. */
const printAll = () => window.print()
const venueInfo = useVenue()
const downloading = ref(false)
async function downloadAll(): Promise<void> {
  downloading.value = true
  try {
    for (const t of board.value?.tables ?? []) {
      downloadPng(await qrCardUrl({ table: t.name, url: tableUrl(t.code), venue: venueInfo.name.value, logo: venueInfo.logo.value }), qrFileName(t.name))
      await new Promise(r => setTimeout(r, 400))
    }
  }
  finally {
    downloading.value = false
  }
}
</script>

<template>
  <div v-if="s">
    <template v-if="!tab">
      <KitTitle sub="Pilih yang mau diubah.">
        Pengaturan
      </KitTitle>
      <section
        v-for="g in groups"
        :key="g.title"
        class="mb-6"
      >
        <h2
          class="mb-3 inline-block rounded-full px-4 py-1 text-lg font-bold"
          :class="g.tone"
        >
          {{ g.title }}
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
          <NuxtLink
            v-for="c in g.cards"
            :key="c.to"
            :to="c.to"
            class="flex items-start gap-3 rounded-2xl border-2 border-line bg-white p-4 hover:border-felt"
          >
            <span
              class="grid size-12 shrink-0 place-items-center rounded-xl"
              :class="g.tone"
            >
              <UIcon
                :name="c.icon"
                class="size-6"
              />
            </span>
            <span class="min-w-0">
              <b class="block text-lg leading-tight">{{ c.label }}</b>
              <span class="mt-1 block text-sm text-ink/75">{{ c.note }}</span>
              <span
                v-if="c.now"
                class="mt-2 inline-block rounded-lg px-2 py-1 text-sm font-semibold"
                :class="c.warn ? 'bg-gold text-ink' : 'bg-jade/15 text-jade-deep'"
              >{{ c.now }}</span>
            </span>
          </NuxtLink>
        </div>
      </section>
    </template>
    <template v-else>
      <NuxtLink
        to="/pos/pengaturan"
        class="btn btn-soft mb-3 print:hidden"
      >
        <UIcon
          name="i-lucide-arrow-left"
          class="size-5"
        /> Semua pengaturan
      </NuxtLink>
      <KitTitle :sub="current?.note">
        {{ current?.label }}
      </KitTitle>
    </template>
    <KitErr :msg="err" />
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <template v-if="tab === 'profil'">
        <PosSettingsForm
          title="Nama dan alamat"
          icon="i-lucide-store"
          tone="green"
          :s="s"
          :fields="[['venue_name', 'Nama tempat', 'text'], ['venue_tagline', 'Kalimat singkat di bawah nama', 'text'], ['venue_address', 'Alamat', 'text'], ['venue_whatsapp', 'Nomor WhatsApp', 'text', 'Tamu menekan tombol hubungi untuk chat ke nomor ini.']]"
          note="Muncul di halaman pemain, papan TV, struk, dan halaman acara."
          @saved="reloadSettings"
        />
        <KitPanel
          title="Logo"
          icon="i-lucide-image"
          tone="gold"
        >
          <div class="flex flex-wrap items-center gap-4">
            <span class="size-28 rounded-2xl bg-festive grid place-items-center p-2">
              <img
                :src="logo || defaultLogo"
                alt="Logo venue"
                class="max-h-full max-w-full object-contain"
              >
            </span>
            <div class="min-w-0 flex-1 basis-56 text-sm">
              <input
                aria-label="Unggah logo"
                type="file"
                accept="image/*"
                class="block w-full"
                @change="shrink($event, 512, false, 'image/webp', 0.9, u => logo = u)"
              >
              <p class="text-sm mt-1 text-ink/60">
                Logo Huhuhaha Mahjong House sudah terpasang. Unggah hanya kalau ingin mengganti. Pakai PNG dengan latar transparan.
              </p>
            </div>
          </div>
          <div class="flex gap-2 mt-3">
            <button
              class="btn btn-main"
              :disabled="logo === (s.venue_logo ?? '')"
              @click="saveSetting({ venue_logo: logo })"
            >
              Simpan logo
            </button>
            <button
              v-if="s.venue_logo"
              class="btn btn-soft"
              @click="logo = ''; saveSetting({ venue_logo: '' })"
            >
              Hapus
            </button>
          </div>
        </KitPanel>
      </template>

      <template v-if="tab === 'fitur'">
        <PosFeatureSettings
          :value="s.features_off"
          @saved="reloadSettings"
        />
        <PosTabSettings
          :value="s.pos_tabs"
          @saved="reloadSettings"
        />
      </template>

      <PosSettingsForm
        v-if="tab === 'struk'"
        title="Struk"
        icon="i-lucide-printer"
        tone="gold"
        :s="s"
        :fields="[
          ['print_kitchen', 'Cetak kertas pesanan untuk dapur', 'switch', 'Pesanan dicetak juga untuk yang menyiapkannya.'],
          ['receipt_footer', 'Tulisan di bawah struk', 'text'],
          ['receipt_width', 'Ukuran kertas struk', { options: [[58, '58 mm (kecil)'], [80, '80 mm (besar)']] }, 'Lihat tulisan di bungkus kertas printer.'],
          ['receipt_copies', 'Struk dicetak berapa lembar', { unit: 'lembar' }],
        ]"
        note="Saat mencetak, pilih ukuran kertas yang sama di jendela cetak."
        @saved="reloadSettings"
      />

      <PosSettingsForm
        v-if="tab === 'jam'"
        title="Jam buka dan pajak"
        icon="i-lucide-clock"
        tone="green"
        :s="s"
        :fields="[
          ['day_cutoff', 'Hari berganti pada', { options: HOURS }, 'Kalau dipilih jam 04.00, transaksi jam 1 malam masih masuk hari sebelumnya.'],
          ['open_hours', 'Buka berapa jam sehari', { unit: 'jam' }, 'Untuk menghitung seberapa sering meja terpakai.'],
          ['tax_pct', 'Pajak yang ditambahkan ke tagihan', { unit: '%' }, 'Biarkan 0 kalau belum wajib pajak daerah (PBJT). Isi 10 kalau sudah.'],
        ]"
        @saved="reloadSettings"
      />

      <template v-if="tab === 'meja' && admin">
        <KitPanel
          title="Daftar meja"
          icon="i-lucide-grid-2x2"
          tone="green"
        >
          <template #right>
            <button
              class="btn btn-main py-1.5"
              @click="edit = { name: `Meja ${admin.tables.length + 1}`, type_id: admin.types[0]?.id ?? 0, pos_x: 0, pos_y: 0 }"
            >
              <UIcon
                name="i-lucide-plus"
                class="size-4"
              /> Tambah meja
            </button>
          </template>
          <ul>
            <li
              v-for="t in admin.tables"
              :key="t.id"
              class="flex flex-wrap items-center justify-between gap-x-3 rounded-lg px-2 py-2 odd:bg-pos"
            >
              <span :class="isActive(t) ? '' : 'line-through opacity-60'"><b>{{ t.name }}</b>, {{ typeName(t.type_id) }}</span>
              <span class="flex gap-3">
                <button
                  type="button"
                  class="btn btn-xs btn-line"
                  @click="moving = t"
                >Atur di denah</button>
                <button
                  type="button"
                  class="btn btn-xs btn-line"
                  @click="edit = { ...t }"
                >Ubah</button>
              </span>
            </li>
          </ul>
          <p class="text-sm mt-2">
            Tarif diatur per jenis meja di menu Harga &amp; paket.
          </p>
        </KitPanel>
        <KitPanel
          title="Denah"
          icon="i-lucide-map"
          tone="gold"
        >
          <p class="text-sm mb-2">
            {{ moving ? `Klik kotak untuk menaruh ${moving.name}.` : 'Pilih "Atur di denah" lalu klik kotak tujuan. Denah dipakai di halaman Meja.' }}
          </p>
          <div class="grid grid-cols-4 gap-2">
            <button
              v-for="i in rows * 4"
              :key="i"
              :disabled="!moving"
              class="h-16 rounded-xl text-sm font-bold"
              :class="[at((i - 1) % 4, Math.floor((i - 1) / 4)) ? 'bg-felt text-tile' : 'border-2 border-dashed border-line', moving ? 'hover:ring-2 ring-gold' : '']"
              @click="place((i - 1) % 4, Math.floor((i - 1) / 4))"
            >
              {{ at((i - 1) % 4, Math.floor((i - 1) / 4))?.name ?? '' }}
            </button>
          </div>
        </KitPanel>
      </template>

      <template v-if="tab === 'skor'">
        <PosSettingsForm
          title="Aturan main"
          icon="i-lucide-dices"
          tone="blue"
          :s="s"
          :fields="[
            ['game_ruleset', 'Aturan utama', { options: RULES }],
            ['big_hand_faan', 'Skor besar dicek staf mulai', { unit: 'poin' }, 'Kemenangan sebesar ini baru dihitung setelah disetujui staf.'],
            ['min_games_season', 'Minimal main untuk jadi juara musim', { unit: 'game' }],
            ['beginner_max', 'Masih disebut pemula sampai', { unit: 'game' }],
          ]"
          note="Skor hanya untuk peringkat. Tidak ada hubungannya dengan uang, deposit, atau poin belanja."
          @saved="reloadSettings(); reloadRules()"
        />
        <PosRuleSettings
          :value="s.rules_off"
          :main="s.game_ruleset"
          @saved="reloadSettings"
        />
        <PosCustomRules @saved="reloadSettings" />
        <KitPanel
          title="Hadiah juara musim"
          icon="i-lucide-trophy"
          tone="gold"
        >
          <PosSettingsForm
            title=""
            :s="s"
            :fields="[['prize_1', 'Juara 1', 'text'], ['prize_2', 'Juara 2', 'text'], ['prize_3', 'Juara 3', 'text']]"
            note="Hanya hadiah non-uang seperti trofi, medali, atau kaus. Uang, voucher, dan saldo ditolak sistem."
            @saved="reloadSettings"
          />
          <div class="mt-4 border-t border-pos pt-3">
            <button
              class="btn btn-gold w-full"
              @click="award"
            >
              Tetapkan juara {{ seasonLabel(prevSeason) }}
            </button>
            <p
              v-if="awardMsg"
              class="text-sm mt-1"
            >
              {{ awardMsg }}
            </p>
          </div>
        </KitPanel>
        <PosSettingsForm
          title="Tanda kemenangan tidak wajar"
          icon="i-lucide-shield-alert"
          tone="red"
          :s="s"
          :fields="[
            ['check_min_hands', 'Diperiksa setelah main', { unit: 'hand' }, 'Dihitung dari 30 hari terakhir.'],
            ['check_win_pct', 'Ditandai kalau menang mulai dari', { unit: '%' }],
          ]"
          note="Pemain yang ditandai muncul di Laporan & keuangan, bagian Perlu dicek."
          @saved="reloadSettings"
        />
      </template>

      <template v-if="tab === 'bayar'">
        <KitPanel
          title="Gambar QRIS"
          icon="i-lucide-qr-code"
          tone="green"
        >
          <img
            v-if="qris"
            :src="qris"
            alt="QRIS terpasang"
            class="max-h-52 rounded-lg mb-2"
          >
          <input
            aria-label="Unggah gambar QRIS"
            type="file"
            accept="image/*"
            class="text-sm block w-full"
            @change="shrink($event, 600, true, 'image/jpeg', 0.85, u => qris = u)"
          >
          <p class="text-sm mt-2">
            Ditampilkan di layar kasir saat tamu memilih bayar QRIS.
          </p>
          <button
            class="btn btn-main mt-3"
            :disabled="qris === (s.qris_image ?? '')"
            @click="saveSetting({ qris_image: qris })"
          >
            Simpan gambar
          </button>
        </KitPanel>
        <PosSettingsForm
          title="Potongan bank dan uang muka"
          icon="i-lucide-landmark"
          tone="gold"
          :s="s"
          :fields="[
            ['qris_mdr_pct', 'Bank memotong QRIS', { unit: '%' }],
            ['qris_mdr_free_upto', 'QRIS tanpa potongan sampai', 'rp'],
            ['edc_fee_pct', 'Bank memotong kartu (mesin EDC)', { unit: '%' }],
            ['reserve_dp', 'Uang muka (DP) reservasi', 'rp'],
          ]"
          note="Aturan Bank Indonesia untuk usaha mikro: 0% sampai Rp500.000, 0,3% di atasnya. Cek lagi ke bank penerbit QRIS Anda."
          @saved="reloadSettings"
        />
      </template>

      <template v-if="tab === 'tamu'">
        <PosSettingsForm
          title="Dari HP tamu"
          icon="i-lucide-smartphone"
          tone="blue"
          :s="s"
          :fields="[
            ['guest_start', 'Pemain boleh mulai meja sendiri', 'switch', 'Lewat scan QR di meja.'],
            ['guest_order', 'Tamu boleh pesan dari HP', 'switch', 'Staf tetap harus menekan Terima dulu.'],
            ['queue_public', 'Tampilkan antrian di halaman umum', 'switch', 'Tamu bisa melihat antrian dari rumah.'],
          ]"
          note="Perubahan di sini langsung tersimpan."
          @saved="reloadSettings"
        />
        <PosSettingsForm
          title="Peringatan untuk staf"
          icon="i-lucide-bell-ring"
          tone="gold"
          :s="s"
          :fields="[
            ['alarm_min', 'Ingatkan sebelum waktu meja habis', { unit: 'menit' }],
            ['kitchen_late_min', 'Pesanan disebut terlambat setelah', { unit: 'menit' }],
          ]"
          @saved="reloadSettings"
        />
      </template>

      <template v-if="tab === 'tv'">
        <PosSettingsForm
          title="Papan TV"
          icon="i-lucide-tv"
          tone="blue"
          :s="s"
          :fields="[['tv_seconds', 'Tampilan berganti setiap', { unit: 'detik' }, 'Antara 5 sampai 120 detik.']]"
          @saved="reloadSettings"
        />
        <KitPanel
          title="Cara memasang"
          icon="i-lucide-circle-help"
          tone="green"
        >
          <ol class="list-decimal space-y-1 pl-5">
            <li>Buka halaman kasir di perangkat yang tersambung ke TV.</li>
            <li>Tekan Papan TV di menu samping.</li>
            <li>Jadikan layar penuh.</li>
          </ol>
        </KitPanel>
      </template>

      <KitPanel
        v-if="tab === 'qr'"
        title="QR tiap meja"
        icon="i-lucide-qr-code"
        tone="green"
        class="lg:col-span-2"
      >
        <p class="text-sm mb-2 print:hidden">
          Unduh kartu QR tiap meja (gambar PNG berbingkai Huhuhaha), lalu cetak dan tempel di mejanya. Punya stiker NFC? Isi dengan alamat di bawah kartu memakai aplikasi NFC Tools.
        </p>
        <div class="mb-3 flex flex-wrap gap-2 print:hidden">
          <button
            class="btn btn-main"
            :disabled="downloading || !board?.tables.length"
            @click="downloadAll"
          >
            <UIcon
              :name="downloading ? 'i-lucide-loader-circle' : 'i-lucide-download'"
              class="size-4"
              :class="{ 'animate-spin': downloading }"
            /> {{ downloading ? 'Mengunduh…' : 'Unduh semua QR' }}
          </button>
          <button
            class="btn btn-soft"
            @click="printAll"
          >
            <UIcon
              name="i-lucide-printer"
              class="size-4"
            /> Cetak semua QR
          </button>
        </div>
        <KitSkel
          v-if="!board"
          kind="cards"
        />
        <div
          v-else
          class="print-area grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          <div
            v-for="t in board.tables"
            :key="t.id"
          >
            <TableQr
              :table="t.name"
              :code="t.code"
              compact
            />
            <p class="mt-1 text-center text-[10px] break-all print:hidden">
              {{ tableUrl(t.code) }}
            </p>
          </div>
        </div>
      </KitPanel>

      <KitPanel
        v-if="tab === 'log'"
        title="200 aktivitas terakhir"
        icon="i-lucide-history"
        tone="red"
        class="lg:col-span-2"
      >
        <p class="text-sm mb-2">
          Semua tindakan sensitif tercatat dan tidak bisa dihapus dari layar ini: diskon, pembatalan, pengembalian dana, koreksi poin, buka kembali hari.
        </p>
        <ul>
          <li
            v-for="a in audit"
            :key="a.id"
            class="flex flex-wrap justify-between gap-x-3 rounded-lg px-2 py-2 odd:bg-pos"
          >
            <span><b>{{ AUDIT[a.action] || a.action }}</b> {{ a.detail }}</span>
            <span class="text-sm">{{ tanggal(a.occurred_at) }} {{ jam(a.occurred_at) }}, {{ a.staff_name || 'tamu' }}</span>
          </li>
        </ul>
      </KitPanel>
    </div>

    <KitModal
      v-if="edit && admin"
      :title="edit.id ? `Ubah ${edit.name}` : 'Tambah meja'"
      @close="edit = null"
    >
      <div class="space-y-3">
        <KitErr :msg="err" />
        <KitField label="Nama">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField label="Jenis meja">
          <select
            v-model.number="edit.type_id"
            class="field"
          >
            <option
              v-for="x in admin.types"
              :key="x.id"
              :value="x.id"
            >
              {{ x.name }}
            </option>
          </select>
        </KitField>
        <label
          v-if="edit.id"
          class="flex gap-2 text-sm"
        >
          <input
            type="checkbox"
            :checked="isActive(edit)"
            @change="edit.active = ($event.target as HTMLInputElement).checked"
          > Aktif
        </label>
        <button
          class="btn btn-main w-full"
          @click="saveTable"
        >
          Simpan
        </button>
      </div>
    </KitModal>
  </div>
</template>
