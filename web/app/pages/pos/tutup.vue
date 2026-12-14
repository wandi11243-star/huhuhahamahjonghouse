<script setup lang="ts">
import { jam, rupiah, tanggal, todayKey } from '~/utils/format'
import type { ReceiptRow } from '~/components/PosReceipt.vue'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner', 'kasir'] })

interface Preview {
  day: string
  cash_system: number
  cash_moves: { ref_type: string, masuk: number, keluar: number }[]
  qris_system: number
  running: { name: string, started_at: string }[]
  open_bills: { id: number, place: string | null, total: number }[]
  open_shifts: { id: number, staff_name: string, opened_at: string }[]
  record: { closed: number | boolean, cash_counted: number, cash_system: number, qris_counted: number, qris_system: number, note: string, staff_name: string | null, closed_at?: string, updated_at?: string } | null
}
interface Sales {
  totals: { bills: number, tables: number, self: number, other: number, partner: number, discount: number, total: number }
  by_method: { method: string, amount: number }[]
  deposit: { topup: number, bonus: number }
  voids: { n: number, total: number }
}
interface CloseRow { day: string, cash_system: number, cash_counted: number, closed: number | boolean }

const NOTES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500]
const REF: Record<string, string> = {
  tagihan: 'Penjualan tunai', topup: 'Isi deposit tunai', refund: 'Pengembalian deposit', pembelian: 'Belanja bahan', biaya: 'Biaya',
  setor_tetangga: 'Setor tetangga', modal: 'Setor modal', prive: 'Ambil pemilik', pindah: 'Pindah ke atau dari bank', pendapatan: 'Pendapatan lain',
  batal_tagihan: 'Batal tagihan', selisih_kas: 'Selisih kas', manual: 'Jurnal manual',
}
const METHOD: Record<string, string> = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit', jam: 'Jam main', dp: 'DP reservasi' }

const { staff } = useSession()
const { get, post } = useApi()
const isOwner = computed(() => staff.value?.role === 'owner')
const today = todayKey()
const day = ref(today)
const p = ref<Preview | null>(null)
const sales = ref<Sales | null>(null)
const settings = ref<Record<string, string | number> | null>(null)
const history = ref<CloseRow[]>([])
const count = reactive<Record<number, string>>({})
const manual = ref<number | ''>('')
const qris = ref<number | ''>('')
const note = ref('')
const err = ref('')
const msg = ref('')

async function load(): Promise<void> {
  try {
    p.value = await get<Preview>('/pos/finance/close', { day: day.value })
    sales.value = await get<Sales>('/pos/report/sales', { from: day.value, to: day.value }).catch(() => null)
    if (isOwner.value) {
      history.value = await get<CloseRow[]>('/pos/finance/closes')
    }
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
onMounted(async () => {
  await load()
  settings.value = await get<Record<string, string | number>>('/pos/settings').catch(() => null)
})
watch(day, () => {
  msg.value = ''
  void load()
})

const counted = computed(() => (manual.value !== '' ? manual.value : NOTES.reduce((a, n) => a + n * (Number(count[n]) || 0), 0)))
const hasCount = computed(() => manual.value !== '' || Object.values(count).some(v => v !== ''))
const diff = computed(() => counted.value - (p.value?.cash_system ?? 0))
const todayNet = computed(() => (p.value?.cash_moves ?? []).reduce((a, m) => a + m.masuk - m.keluar, 0))
const closed = computed(() => Boolean(p.value?.record?.closed))
const rec = computed(() => (closed.value ? p.value?.record ?? null : null))
const recAt = computed(() => rec.value?.closed_at ?? rec.value?.updated_at ?? '')

const z = computed<ReceiptRow[]>(() => {
  const s = sales.value
  const pv = p.value
  if (!pv) {
    return []
  }
  const r = rec.value
  const rows: ReceiptRow[] = []
  if (s) {
    const t = s.totals
    rows.push(['Tagihan lunas', String(t.bills)], ['Sewa meja', rupiah(t.tables)], ['Minuman', rupiah(t.self)], ['Lain-lain', rupiah(t.other)],
      ['Makanan tetangga', rupiah(t.partner)], ['Diskon', rupiah(-t.discount)], '-', ['OMZET', rupiah(t.total), true], '-',
      ...s.by_method.map(m => [METHOD[m.method] ?? m.method, rupiah(Number(m.amount))] as ReceiptRow),
      '-', ['Isi deposit', rupiah(s.deposit.topup)], ['Bonus deposit', rupiah(s.deposit.bonus)], '-')
  }
  rows.push(['Kas menurut sistem', rupiah(r?.cash_system ?? pv.cash_system)])
  if (r) {
    rows.push(['Kas dihitung', rupiah(r.cash_counted)], ['Selisih', rupiah(r.cash_counted - r.cash_system), true], ['QRIS sistem', rupiah(r.qris_system)], ['QRIS di aplikasi', rupiah(r.qris_counted)])
  }
  if (s?.voids.n) {
    rows.push(['Dibatalkan', `${s.voids.n}, ${rupiah(Number(s.voids.total))}`])
  }
  return rows
})

async function act(fn: () => Promise<unknown>, ok: string): Promise<void> {
  err.value = ''
  try {
    await fn()
    msg.value = ok
    await load()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
function doClose(): void {
  const pv = p.value
  if (!pv) {
    return
  }
  if ((pv.running.length || pv.open_bills.length) && !window.confirm('Masih ada meja jalan atau tagihan belum dibayar. Tetap tutup hari? Tagihan itu akan masuk hari berikutnya.')) {
    return
  }
  void act(() => post('/pos/finance/close', { day: day.value, cash_counted: counted.value, qris_counted: qris.value === '' ? pv.qris_system : qris.value, note: note.value || undefined }),
    'Hari ditutup. Transaksi baru akan masuk hari usaha berikutnya setelah jam pergantian hari.')
}
function reopen(): void {
  if (window.confirm(`Buka kembali hari ${day.value}? Transaksi bisa ditambah lagi.`)) {
    void act(() => post('/pos/finance/reopen', { day: day.value }), 'Hari dibuka kembali.')
  }
}
const printNow = (): void => {
  setTimeout(() => window.print(), 50)
}
</script>

<template>
  <div>
    <KitTitle :sub="`Hari usaha ${day}. Pergantian hari jam ${String(settings?.day_cutoff ?? 4).padStart(2, '0')}.00.`">
      Tutup hari
      <template
        v-if="isOwner"
        #right
      >
        <input
          v-model="day"
          aria-label="Hari usaha"
          type="date"
          class="field !w-auto"
          :max="today"
        >
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <KitErr
      :msg="msg"
      ok
    />
    <template v-if="p">
      <div
        v-if="!closed && (p.running.length || p.open_bills.length)"
        class="rounded-xl border-2 border-gold bg-gold/15 p-3 text-sm mb-4"
      >
        <b>Selesaikan dulu sebelum menutup.</b>
        <p v-if="p.running.length">
          Meja masih jalan: {{ p.running.map(r => `${r.name} sejak ${jam(r.started_at)}`).join(', ') }}.
        </p>
        <p v-if="p.open_bills.length">
          Tagihan belum dibayar: {{ p.open_bills.map(b => `#${b.id} ${b.place ?? ''} ${rupiah(b.total)}`).join(', ') }}.
        </p>
      </div>
      <div
        v-if="p.open_shifts.length"
        class="rounded-xl bg-white p-3 text-sm mb-4"
      >
        Shift masih terbuka: {{ p.open_shifts.map(x => `${x.staff_name} sejak ${jam(x.opened_at)}`).join(', ') }}. Sebaiknya setiap kasir menutup shift dulu.
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4">
        <div class="space-y-4">
          <PosShiftCard
            v-if="day === today"
            @changed="load"
          />
          <KitPanel title="Uang tunai di laci">
            <KitRow
              k="Saldo laci sebelum hari ini"
              :v="rupiah(p.cash_system - todayNet)"
              muted
            />
            <KitRow
              v-for="m in p.cash_moves"
              :key="m.ref_type"
              :k="REF[m.ref_type] ?? m.ref_type"
              :v="rupiah(m.masuk - m.keluar)"
            />
            <KitRow
              k="Seharusnya ada di laci"
              :v="rupiah(rec ? rec.cash_system : p.cash_system)"
              strong
            />
            <template v-if="!closed">
              <h3 class="font-bold mt-4 mb-2">
                Hitung uang
              </h3>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label
                  v-for="n in NOTES"
                  :key="n"
                  class="text-sm"
                ><span class="num">{{ n >= 1000 ? `${n / 1000}rb` : n }}</span>
                  <input
                    :aria-label="`Lembar ${n}`"
                    class="field num"
                    inputmode="numeric"
                    placeholder="0"
                    :value="count[n] ?? ''"
                    @input="manual = ''; count[n] = ($event.target as HTMLInputElement).value.replace(/\D/g, '')"
                  ></label>
              </div>
              <KitField
                label="Atau ketik total langsung"
                class="mt-3 block"
              >
                <KitMoney
                  v-model="manual"
                  label="Total uang di laci"
                />
              </KitField>
              <p
                v-if="hasCount"
                class="mt-3 rounded-xl p-3 font-bold"
                :class="diff === 0 ? 'bg-bamboo/15' : 'bg-red-dot/10 text-red-dot'"
              >
                Dihitung {{ rupiah(counted) }}. {{ diff === 0 ? 'Pas.' : diff > 0 ? `Lebih ${rupiah(diff)}.` : `Kurang ${rupiah(-diff)}.` }}
              </p>
            </template>
            <template v-if="rec">
              <KitRow
                k="Dihitung saat tutup"
                :v="rupiah(rec.cash_counted)"
              />
              <KitRow
                k="Selisih"
                :v="rupiah(rec.cash_counted - rec.cash_system)"
                strong
              />
            </template>
          </KitPanel>
          <KitPanel title="QRIS">
            <KitRow
              k="QRIS menurut sistem (bayar dan isi deposit)"
              :v="rupiah(p.qris_system)"
            />
            <KitField
              v-if="!closed"
              label="Total di aplikasi bank atau QRIS hari ini"
              hint="Buka mutasi di aplikasi, jumlahkan uang masuk hari ini."
            >
              <KitMoney
                v-model="qris"
                label="Total QRIS di aplikasi"
              />
            </KitField>
            <KitRow
              v-else
              k="Di aplikasi saat tutup"
              :v="rupiah(rec?.qris_counted)"
            />
            <p
              v-if="!closed && qris !== '' && qris !== p.qris_system"
              class="text-sm text-red-dot font-semibold mt-2"
            >
              Beda {{ rupiah(qris - p.qris_system) }}. Cocokkan transaksi satu per satu sebelum tutup.
            </p>
          </KitPanel>
          <KitPanel
            v-if="!closed"
            title="Tutup"
          >
            <KitField
              label="Catatan"
              hint="Wajib diisi bila ada selisih."
            >
              <textarea
                v-model="note"
                class="field"
                rows="2"
              />
            </KitField>
            <button
              type="button"
              class="btn btn-main w-full mt-3"
              :disabled="!hasCount || (diff !== 0 && note.trim().length < 3)"
              @click="doClose"
            >
              <UIcon
                name="i-lucide-lock"
                class="size-[17px]"
              /> Tutup hari {{ day }}
            </button>
            <p class="text-xs mt-2">
              Setelah ditutup, transaksi hari ini terkunci. Selisih kas dicatat ke akun selisih kas. Hanya pemilik yang bisa membuka kembali.
            </p>
          </KitPanel>
          <KitPanel
            v-else
            title="Sudah ditutup"
          >
            <p class="text-sm">
              Ditutup {{ rec?.staff_name }}{{ recAt ? ` pada ${tanggal(recAt)} ${jam(recAt)}` : '' }}.{{ rec?.note ? ` Catatan: ${rec.note}` : '' }}
            </p>
            <button
              v-if="isOwner"
              type="button"
              class="btn btn-soft mt-3"
              @click="reopen"
            >
              <UIcon
                name="i-lucide-lock-open"
                class="size-4"
              /> Buka kembali
            </button>
          </KitPanel>
        </div>
        <div class="space-y-4">
          <KitPanel title="Laporan tutup hari">
            <template #right>
              <button
                type="button"
                class="btn btn-soft py-1.5"
                @click="printNow"
              >
                <UIcon
                  name="i-lucide-printer"
                  class="size-4"
                /> Cetak
              </button>
            </template>
            <template
              v-for="(r, i) in z"
              :key="i"
            >
              <hr
                v-if="r === '-'"
                class="my-1 border-pos"
              >
              <KitRow
                v-else
                :k="r[0]"
                :v="r[1]"
                :strong="r[2]"
              />
            </template>
          </KitPanel>
          <PosReceipt
            hidden
            :settings="settings"
            :title="`TUTUP HARI ${day}`"
            :meta="[rec ? `Ditutup ${rec.staff_name ?? ''}` : 'Belum ditutup']"
            :rows="z"
          />
          <KitPanel
            v-if="isOwner && history.length"
            title="Riwayat tutup hari"
          >
            <ul class="text-sm">
              <li
                v-for="h in history"
                :key="h.day"
                class="flex justify-between py-1.5 border-t border-pos first:border-0"
              >
                <button
                  type="button"
                  class="underline"
                  @click="day = h.day"
                >
                  {{ h.day }}
                </button>
                <span
                  class="num"
                  :class="h.cash_counted - h.cash_system ? 'text-red-dot font-semibold' : ''"
                >{{ h.closed ? `selisih ${rupiah(h.cash_counted - h.cash_system)}` : 'dibuka lagi' }}</span>
              </li>
            </ul>
          </KitPanel>
        </div>
      </div>
    </template>
  </div>
</template>
