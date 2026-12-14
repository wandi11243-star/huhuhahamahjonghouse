<script setup lang="ts">
import { renderSVG } from 'uqr'
import defaultLogo from '~/assets/logo.webp'
import { jam, seasonLabel, tanggal } from '~/utils/format'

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
const TABS = [['venue', 'Tampilan venue'], ['usaha', 'Jam dan struk'], ['meja', 'Meja dan denah'], ['skor', 'Skor dan musim'], ['bayar', 'Pembayaran'], ['tamu', 'Layanan tamu'], ['qr', 'QR dan NFC meja'], ['log', 'Log aktivitas']] as const
type Tab = typeof TABS[number][0]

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
const tab = ref<Tab>((TABS.find(t => t[0] === route.query.tab)?.[0]) ?? 'venue')
const { data: s, reload: reloadSettings } = usePoll<Record<string, string>>('/pos/settings', 0)
const { data: board } = usePoll<{ tables: { id: number, name: string, code: string }[] }>(() => (tab.value === 'qr' ? '/pos/tables' : ''), 0)
const { data: admin, reload: reloadAdmin } = usePoll<{ tables: VenueTable[], types: TableType[] }>(() => (tab.value === 'meja' ? '/pos/tables/admin' : ''), 0)
const { data: audit } = usePoll<AuditRow[]>(() => (tab.value === 'log' ? '/pos/audit' : ''), 0)

const err = ref('')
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

/* QR meja */
const tableUrl = (code: string) => `${window.location.origin}/m/${code}`
const qrOf = (code: string) => `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(tableUrl(code), { border: 1 }).replace(/#000(000)?/gi, '#2A1512'))}`
const printAll = () => window.print()
</script>

<template>
  <div v-if="s">
    <KitTitle>Pengaturan</KitTitle>
    <KitTabs
      v-model="tab"
      :items="TABS"
    />
    <KitErr :msg="err" />
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <template v-if="tab === 'venue'">
        <PosSettingsForm
          title="Identitas venue"
          :s="s"
          :fields="[['venue_name', 'Nama venue', 'text'], ['venue_tagline', 'Kalimat singkat di halaman tamu', 'text'], ['venue_address', 'Alamat', 'text'], ['venue_whatsapp', 'WhatsApp venue', 'text', 'Untuk tombol hubungi di halaman tamu dan reservasi.']]"
          note="Muncul di halaman pemain, papan TV, struk, dan halaman acara."
          @saved="reloadSettings"
        />
        <KitPanel title="Logo">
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
              <p class="text-xs mt-1 text-ink/60">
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
        <PosFeatureSettings
          :value="s.features_off"
          @saved="reloadSettings"
        />
        <PosTabSettings
          :value="s.pos_tabs"
          @saved="reloadSettings"
        />
      </template>

      <template v-if="tab === 'usaha'">
        <PosSettingsForm
          title="Struk dan printer"
          :s="s"
          :fields="[['receipt_footer', 'Tulisan bawah struk', 'text'], ['receipt_width', 'Lebar kertas (58 atau 80 mm)'], ['receipt_copies', 'Jumlah salinan struk'], ['print_kitchen', 'Cetak tiket dapur (1 ya, 0 tidak)']]"
          note="Printer thermal Bluetooth atau USB dicetak lewat dialog cetak browser. Pilih ukuran kertas yang sama dengan lebar di atas."
          @saved="reloadSettings"
        />
        <PosSettingsForm
          title="Jam usaha dan pajak"
          :s="s"
          :fields="[['day_cutoff', 'Pergantian hari usaha (jam)', 'num', 'Isi 4 berarti transaksi jam 01.00 masih masuk hari sebelumnya.'], ['open_hours', 'Lama buka per hari (jam)', 'num', 'Dipakai untuk menghitung persen pemakaian meja.'], ['tax_pct', 'Pajak daerah (%)', 'num', 'Isi 10 kalau sudah wajib PBJT. Biarkan 0 selama di bawah batas.']]"
          @saved="reloadSettings"
        />
      </template>

      <template v-if="tab === 'meja' && admin">
        <KitPanel title="Daftar meja">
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
          <ul class="text-sm">
            <li
              v-for="t in admin.tables"
              :key="t.id"
              class="flex justify-between py-1.5 border-t border-pos first:border-0"
            >
              <span :class="isActive(t) ? '' : 'line-through opacity-60'"><b>{{ t.name }}</b>, {{ typeName(t.type_id) }}</span>
              <span class="flex gap-3">
                <button
                  class="underline"
                  @click="moving = t"
                >Atur di denah</button>
                <button
                  class="underline"
                  @click="edit = { ...t }"
                >Ubah</button>
              </span>
            </li>
          </ul>
          <p class="text-xs mt-2">
            Tarif diatur per jenis meja di menu Harga &amp; paket.
          </p>
        </KitPanel>
        <KitPanel title="Denah">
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
          title="Aturan skor permainan"
          :s="s"
          :fields="[['game_ruleset', 'Aturan utama (orama108, orama108_pemula, hk18, chicken, manual)', 'text'], ['big_hand_faan', 'Hand besar ditahan mulai (poin)', 'num', 'Dicatat pemain dari HP, perlu disetujui staf.'], ['min_games_season', 'Minimal game untuk juara musim'], ['beginner_max', 'Batas game kategori pemula'], ['check_min_hands', 'Cek pola: minimal hand 30 hari'], ['check_win_pct', 'Cek pola: tingkat menang (%)']]"
          note="Skor hanya untuk peringkat. Tidak terhubung ke deposit, poin belanja, atau uang."
          @saved="reloadSettings"
        />
        <KitPanel title="Hadiah juara musim">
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
      </template>

      <template v-if="tab === 'bayar'">
        <KitPanel title="Gambar QRIS">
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
          <p class="text-xs mt-2">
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
          title="Potongan bank"
          :s="s"
          :fields="[['qris_mdr_pct', 'Potongan QRIS (%)'], ['qris_mdr_free_upto', 'QRIS gratis sampai nilai', 'rp'], ['edc_fee_pct', 'Potongan kartu EDC (%)'], ['reserve_dp', 'DP reservasi standar', 'rp']]"
          note="Aturan Bank Indonesia untuk usaha mikro: 0% sampai Rp500.000, 0,3% di atasnya. Cek lagi ke bank penerbit QRIS Anda."
          @saved="reloadSettings"
        />
      </template>

      <PosSettingsForm
        v-if="tab === 'tamu'"
        title="Layanan dari HP tamu"
        :s="s"
        :fields="[['guest_start', 'Pemain bisa memulai meja sendiri dari QR (1 ya, 0 tidak)'], ['guest_order', 'Tamu bisa pesan dari HP (1 ya, 0 tidak)'], ['kitchen_late_min', 'Pesanan dianggap terlambat setelah (menit)'], ['queue_public', 'Tampilkan antrian di halaman publik (1 ya, 0 tidak)'], ['alarm_min', 'Alarm meja sebelum waktu habis (menit)'], ['tv_seconds', 'Papan TV berganti setiap (detik, 5 sampai 120)']]"
        note="Pesanan dari HP masuk sebagai menunggu konfirmasi. Stok baru dipotong setelah staf menerima."
        @saved="reloadSettings"
      />

      <KitPanel
        v-if="tab === 'qr'"
        title="QR dan NFC meja"
        class="lg:col-span-2"
      >
        <p class="text-sm mb-2 print:hidden">
          Stiker NFC di meja berisi alamat yang sama dengan QR. Tulis dengan aplikasi NFC Tools.
        </p>
        <button
          class="btn btn-soft mb-3 print:hidden"
          @click="printAll"
        >
          <UIcon
            name="i-lucide-printer"
            class="size-4"
          /> Cetak semua QR
        </button>
        <div class="print-area grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div
            v-for="t in board?.tables ?? []"
            :key="t.id"
            class="text-center break-inside-avoid"
          >
            <img
              :src="qrOf(t.code)"
              :alt="`QR ${t.name}`"
              class="w-full"
            >
            <p class="font-display font-extrabold text-xl">
              {{ t.name }}
            </p>
            <p class="text-xs">
              Scan atau tempel HP untuk catat skor
            </p>
            <p class="text-[10px] break-all print:hidden">
              {{ tableUrl(t.code) }}
            </p>
          </div>
        </div>
      </KitPanel>

      <KitPanel
        v-if="tab === 'log'"
        title="200 aktivitas terakhir"
        class="lg:col-span-2"
      >
        <p class="text-sm mb-2">
          Semua tindakan sensitif tercatat dan tidak bisa dihapus dari layar ini: diskon, pembatalan, pengembalian dana, koreksi poin, buka kembali hari.
        </p>
        <ul class="text-sm">
          <li
            v-for="a in audit"
            :key="a.id"
            class="flex justify-between gap-3 py-1.5 border-t border-pos first:border-0"
          >
            <span><b>{{ AUDIT[a.action] || a.action }}</b> {{ a.detail }}</span>
            <span class="shrink-0 text-xs">{{ tanggal(a.occurred_at) }} {{ jam(a.occurred_at) }}, {{ a.staff_name || 'tamu' }}</span>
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
