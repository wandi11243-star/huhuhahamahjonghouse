<script setup lang="ts">
import { jam, rupiah, todayKey } from '~/utils/format'
import { downloadCsv } from '~/utils/range'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner', 'kasir'] })

interface Line { code: string, name: string, balance: number }
interface PL { from: string, to: string, total_revenue: number, total_cogs: number, gross: number, total_opex: number, net: number, revenue: Line[], cogs: Line[], opex: Line[] }
interface BS { assets: Line[], liabilities: Line[], equity: Line[], earnings: number, total_assets: number, total_liabilities: number, total_equity: number, balanced: boolean, deposit_check: { ledger: number, members: number } }
interface Cashflow { from: string, to: string, opening: number, rows: { ref_type: string, account: string, masuk: number, keluar: number }[] }
interface JournalRow { id: number, business_day: string, occurred_at: string, memo: string | null, ref_type: string, ref_id: string | number | null, staff_name: string | null, lines: { id: number, account: string, name: string, debit: number, credit: number }[] }
interface Ledger { from: string, to: string, opening: number, closing: number, lines: { day: string, memo: string | null, ref_type: string, debit: number, credit: number, balance: number }[] }
interface Account { code: string, name: string, type: string, active: boolean, system?: boolean, balance?: number }
interface AccountEdit { create?: boolean, code: string, name: string, type: string, active?: boolean, system?: boolean }
interface ManualLine { account: string, debit: number | '', credit: number | '' }

const TYPES: [string, string, string][] = [
  ['biaya', 'Bayar biaya', 'Gaji, listrik, sewa, gas, sabun, dan pengeluaran rutin lain.'],
  ['modal', 'Setor modal', 'Uang pribadi pemilik masuk ke usaha.'],
  ['prive', 'Ambil uang pemilik', 'Pemilik mengambil uang usaha untuk keperluan pribadi.'],
  ['pindah', 'Pindah kas dan bank', 'Setor tunai ke bank, atau tarik dari bank ke laci.'],
  ['pendapatan', 'Pendapatan lain', 'Uang masuk di luar penjualan, misalnya sewa tempat untuk acara.'],
]
const REF: Record<string, string> = {
  tagihan: 'Penjualan', bayar_duluan: 'Bayar duluan', batal_tagihan: 'Batal tagihan', topup: 'Isi deposit', refund: 'Pengembalian deposit',
  pembelian: 'Belanja bahan', stok: 'Koreksi stok', setor_tetangga: 'Setor tetangga', selisih_kas: 'Selisih kas',
  biaya: 'Biaya', modal: 'Modal', prive: 'Prive', pindah: 'Pindah kas', pendapatan: 'Pendapatan lain', manual: 'Jurnal manual',
}
const TYPE_NAME: Record<string, string> = { aset: 'Aset', kewajiban: 'Kewajiban', modal: 'Modal', pendapatan: 'Pendapatan', beban: 'Beban' }
const HIDDEN_EXPENSE = ['5-100', '5-200', '6-700', '6-800', '6-950']

const { staff, staffStatus } = useSession()
const { post } = useApi()
const isOwner = computed(() => staff.value?.role === 'owner')
const today = computed(() => staffStatus.value?.today || todayKey())
const tab = ref(isOwner.value ? 'labarugi' : 'catat')
const range = ref<[string, string]>([`${today.value.slice(0, 7)}-01`, today.value])
const asOf = ref(today.value)
const tabs = computed<[string, string][]>(() => (isOwner.value
  ? [['labarugi', 'Laba rugi'], ['neraca', 'Neraca'], ['aruskas', 'Arus kas'], ['catat', 'Catat transaksi'], ['jurnal', 'Jurnal'], ['buku', 'Buku besar'], ['akun', 'Daftar akun']]
  : [['catat', 'Catat biaya']]))
const q = computed(() => `from=${range.value[0]}&to=${range.value[1]}`)

const { data: accounts, reload: reloadAccounts } = usePoll<Account[]>('/pos/finance/accounts', 0)
const { data: pl } = usePoll<PL>(() => (tab.value === 'labarugi' ? `/pos/finance/pl?${q.value}` : ''), 0)
const { data: bs } = usePoll<BS>(() => (tab.value === 'neraca' ? `/pos/finance/balance?to=${asOf.value}` : ''), 0)
const { data: cf } = usePoll<Cashflow>(() => (tab.value === 'aruskas' ? `/pos/finance/cashflow?${q.value}` : ''), 0)
const { data: journals, reload: reloadJournals } = usePoll<JournalRow[]>(() => (tab.value === 'jurnal' ? `/pos/finance/journals?${q.value}` : ''), 0)
const code = ref('1-100')
const { data: ledger } = usePoll<Ledger>(() => (tab.value === 'buku' ? `/pos/finance/ledger?account=${code.value}&${q.value}` : ''), 0)

const err = ref('')
const msg = ref('')
async function act(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  msg.value = ''
  try {
    await fn()
    return true
  }
  catch (x) {
    err.value = (x as Error).message
    return false
  }
}

// Catat transaksi
const f = reactive({ type: 'biaya', account: '', amount: '' as number | '', method: 'tunai', direction: 'ke_bank', memo: '' })
const types = computed(() => (isOwner.value ? TYPES : TYPES.slice(0, 1)))
const beban = computed(() => (accounts.value ?? []).filter(a => a.type === 'beban' && a.active && !HIDDEN_EXPENSE.includes(a.code)))
const incoming = computed(() => f.type === 'modal' || f.type === 'pendapatan')
async function submit(): Promise<void> {
  const amount = Number(f.amount)
  const label = types.value.find(t => t[0] === f.type)?.[1] ?? ''
  if (await act(() => post('/pos/finance/cash', { ...f, amount, account: f.account || undefined }))) {
    msg.value = `${label} ${rupiah(amount)} tercatat.`
    f.amount = ''
    f.memo = ''
  }
}

// Laba rugi
const nonZero = (rows: Line[]): Line[] => rows.filter(r => r.balance)
const margin = (v: number): string => (pl.value?.total_revenue ? `${Math.round((v / pl.value.total_revenue) * 100)}%` : '-')
function plCsv(): void {
  const p = pl.value
  if (p) {
    downloadCsv(`laba-rugi-${p.from}-${p.to}.csv`, [['Akun', 'Nama', 'Saldo'], ...[...p.revenue, ...p.cogs, ...p.opex].map(r => [r.code, r.name, r.balance]), ['', 'Laba bersih', p.net]])
  }
}

// Arus kas
const flow = computed(() => {
  const groups: Record<string, { masuk: number, keluar: number }> = {}
  for (const r of cf.value?.rows ?? []) {
    const g = (groups[r.ref_type] ||= { masuk: 0, keluar: 0 })
    g.masuk += r.masuk
    g.keluar += r.keluar
  }
  const rows = Object.entries(groups).filter(([k]) => k !== 'pindah')
  return { rows, in: rows.reduce((a, [, g]) => a + g.masuk, 0), out: rows.reduce((a, [, g]) => a + g.keluar, 0) }
})

// Jurnal
const filter = ref('')
const shownJournals = computed(() => (journals.value ?? []).filter(j => !filter.value || j.ref_type === filter.value))
const manual = ref<{ memo: string, lines: ManualLine[] } | null>(null)
const blankLine = (): ManualLine => ({ account: '', debit: '', credit: '' })
const dSum = computed(() => (manual.value?.lines ?? []).reduce((a, l) => a + (Number(l.debit) || 0), 0))
const cSum = computed(() => (manual.value?.lines ?? []).reduce((a, l) => a + (Number(l.credit) || 0), 0))
async function saveManual(): Promise<void> {
  const m = manual.value
  if (m && await act(() => post('/pos/finance/manual', { memo: m.memo, lines: m.lines.filter(l => l.account).map(l => ({ account: l.account, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })) }))) {
    manual.value = null
    await reloadJournals()
  }
}

// Daftar akun
const groups = computed(() => {
  const g: Record<string, Account[]> = {}
  for (const a of accounts.value ?? []) {
    (g[a.type] ||= []).push(a)
  }
  return g
})
const edit = ref<AccountEdit | null>(null)
async function saveAccount(): Promise<void> {
  const e = edit.value
  if (e && await act(() => post('/pos/finance/accounts', { create: e.create, code: e.code, name: e.name, type: e.type, active: e.active !== false }))) {
    edit.value = null
    await reloadAccounts()
  }
}
function print(): void {
  window.print()
}
</script>

<template>
  <div class="print-area">
    <KitTitle :sub="isOwner ? 'Semua penjualan, deposit, belanja, dan setoran tercatat otomatis.' : 'Catat pengeluaran yang dibayar dari laci.'">
      {{ isOwner ? 'Pembukuan' : 'Catat biaya' }}
      <template
        v-if="isOwner"
        #right
      >
        <button
          type="button"
          class="btn btn-soft print:hidden"
          @click="print"
        >
          <UIcon
            name="i-lucide-printer"
            class="size-4"
          /> Cetak
        </button>
      </template>
    </KitTitle>
    <div
      v-if="isOwner"
      class="print:hidden"
    >
      <KitTabs
        v-model="tab"
        :items="tabs"
      />
    </div>
    <div
      v-if="isOwner && ['labarugi', 'aruskas', 'jurnal', 'buku'].includes(tab)"
      class="mb-4"
    >
      <KitRange
        v-model="range"
        :today="today"
      />
    </div>

    <!-- Catat transaksi -->
    <div
      v-if="tab === 'catat'"
      class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4"
    >
      <KitPanel title="Jenis transaksi">
        <div class="space-y-2">
          <button
            v-for="[k, t, d] in types"
            :key="k"
            type="button"
            class="w-full text-left rounded-xl p-3 border-2"
            :class="f.type === k ? 'border-felt bg-felt text-tile' : 'border-pos bg-white'"
            @click="f.type = k"
          >
            <b>{{ t }}</b><span class="block text-sm opacity-85">{{ d }}</span>
          </button>
        </div>
      </KitPanel>
      <KitPanel title="Rincian">
        <KitErr :msg="err" />
        <KitErr
          :msg="msg"
          ok
        />
        <div class="space-y-3">
          <KitField
            v-if="f.type === 'biaya'"
            label="Akun biaya"
          >
            <select
              v-model="f.account"
              class="field"
            >
              <option value="">
                Pilih
              </option>
              <option
                v-for="a in beban"
                :key="a.code"
                :value="a.code"
              >
                {{ a.name }}
              </option>
            </select>
          </KitField>
          <KitField label="Jumlah">
            <KitMoney v-model="f.amount" />
          </KitField>
          <div
            v-if="f.type === 'pindah'"
            class="grid grid-cols-2 gap-2"
          >
            <button
              v-for="[k, t] in [['ke_bank', 'Setor tunai ke bank'], ['ke_kas', 'Tarik bank ke laci']]"
              :key="k"
              type="button"
              class="btn"
              :class="f.direction === k ? 'btn-main' : 'btn-soft'"
              @click="f.direction = k!"
            >
              {{ t }}
            </button>
          </div>
          <div
            v-else
            class="grid grid-cols-2 gap-2"
          >
            <button
              v-for="[k, t] in [['tunai', incoming ? 'Masuk ke laci' : 'Dari laci tunai'], ['bank', incoming ? 'Masuk ke bank' : 'Dari bank']]"
              :key="k"
              type="button"
              class="btn"
              :class="f.method === k ? 'btn-main' : 'btn-soft'"
              @click="f.method = k!"
            >
              {{ t }}
            </button>
          </div>
          <KitField
            label="Keterangan"
            hint="Contoh: token listrik November, gaji Rina minggu 2."
          >
            <input
              v-model="f.memo"
              class="field"
            >
          </KitField>
          <button
            type="button"
            class="btn btn-main w-full"
            :disabled="!f.amount"
            @click="submit"
          >
            Simpan transaksi
          </button>
          <p class="text-xs">
            Simpan nota atau foto bukti di map harian. Transaksi yang salah dibetulkan pemilik lewat jurnal manual, tidak dihapus.
          </p>
        </div>
      </KitPanel>
    </div>

    <!-- Laba rugi -->
    <div
      v-if="tab === 'labarugi' && pl"
      class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4"
    >
      <KitPanel :title="`Laba rugi ${pl.from} sampai ${pl.to}`">
        <h3 class="font-bold mt-1">
          Pendapatan
        </h3>
        <KitRow
          v-for="r in nonZero(pl.revenue)"
          :key="r.code"
          :k="r.name"
          :v="rupiah(r.balance)"
        />
        <KitRow
          k="Total pendapatan bersih"
          :v="rupiah(pl.total_revenue)"
          strong
        />
        <h3 class="font-bold mt-4">
          Harga pokok
        </h3>
        <KitRow
          v-for="r in nonZero(pl.cogs)"
          :key="r.code"
          :k="r.name"
          :v="rupiah(r.balance)"
        />
        <KitRow
          k="Laba kotor"
          :v="`${rupiah(pl.gross)} (${margin(pl.gross)})`"
          strong
        />
        <h3 class="font-bold mt-4">
          Biaya operasional
        </h3>
        <KitRow
          v-for="r in nonZero(pl.opex)"
          :key="r.code"
          :k="r.name"
          :v="rupiah(r.balance)"
        />
        <KitRow
          k="Total biaya"
          :v="rupiah(pl.total_opex)"
          strong
        />
        <div
          class="mt-4 rounded-xl p-3"
          :class="pl.net >= 0 ? 'bg-bamboo/15' : 'bg-red-dot/10'"
        >
          <KitRow
            k="Laba bersih"
            :v="`${rupiah(pl.net)} (${margin(pl.net)})`"
            strong
          />
        </div>
        <button
          type="button"
          class="btn btn-soft mt-3 print:hidden"
          @click="plCsv"
        >
          <UIcon
            name="i-lucide-download"
            class="size-4"
          /> CSV
        </button>
      </KitPanel>
      <KitPanel title="Cara membaca">
        <p class="text-sm">
          Pendapatan makanan tetangga hanya komisinya, karena sisanya milik tetangga. Isi deposit tidak dihitung sebagai pendapatan sampai dipakai bermain atau belanja.
        </p>
        <p class="text-sm mt-2">
          Diskon dan tukar poin mengurangi pendapatan. Bonus deposit dicatat sebagai biaya promosi, jadi kelihatan berapa harga program loyalty.
        </p>
        <p class="text-sm mt-2">
          Gaji, sewa ruko, dan listrik baru muncul kalau dicatat di Catat transaksi. Tanpa itu laba bersih kelihatan lebih besar dari aslinya.
        </p>
      </KitPanel>
    </div>

    <!-- Neraca -->
    <template v-if="tab === 'neraca'">
      <div class="flex items-center gap-2 mb-3 print:hidden">
        <span class="text-sm">Per tanggal</span>
        <input
          v-model="asOf"
          aria-label="Per tanggal"
          type="date"
          class="field !w-auto !py-1.5"
        >
      </div>
      <template v-if="bs">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <KitPanel title="Aset">
            <KitRow
              v-for="r in bs.assets"
              :key="r.code"
              :k="r.name"
              :v="rupiah(r.balance)"
            />
            <KitRow
              k="Total aset"
              :v="rupiah(bs.total_assets)"
              strong
            />
          </KitPanel>
          <KitPanel title="Kewajiban dan modal">
            <KitRow
              v-for="r in bs.liabilities"
              :key="r.code"
              :k="r.name"
              :v="rupiah(r.balance)"
            />
            <KitRow
              k="Total kewajiban"
              :v="rupiah(bs.total_liabilities)"
              strong
            />
            <div class="h-3" />
            <KitRow
              v-for="r in bs.equity"
              :key="r.code"
              :k="r.name"
              :v="rupiah(r.balance)"
            />
            <KitRow
              k="Laba berjalan"
              :v="rupiah(bs.earnings)"
            />
            <KitRow
              k="Total modal"
              :v="rupiah(bs.total_equity)"
              strong
            />
            <KitRow
              k="Kewajiban dan modal"
              :v="rupiah(bs.total_liabilities + bs.total_equity)"
              strong
            />
          </KitPanel>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-sm">
          <p
            class="rounded-xl p-3"
            :class="bs.balanced ? 'bg-bamboo/15' : 'bg-red-dot/10'"
          >
            <b>{{ bs.balanced ? 'Neraca seimbang.' : 'Neraca tidak seimbang.' }}</b> {{ bs.balanced ? 'Aset sama dengan kewajiban ditambah modal.' : 'Hubungi pembuat sistem.' }}
          </p>
          <p
            class="rounded-xl p-3"
            :class="bs.deposit_check.ledger === bs.deposit_check.members ? 'bg-bamboo/15' : 'bg-red-dot/10'"
          >
            <b>Deposit member {{ bs.deposit_check.ledger === bs.deposit_check.members ? 'cocok' : 'tidak cocok' }}.</b> Buku {{ rupiah(bs.deposit_check.ledger) }}, saldo semua kartu {{ rupiah(bs.deposit_check.members) }}.
          </p>
        </div>
      </template>
    </template>

    <!-- Arus kas -->
    <KitPanel
      v-if="tab === 'aruskas' && cf"
      title="Arus kas dan bank"
    >
      <KitRow
        :k="`Saldo awal ${cf.from}`"
        :v="rupiah(cf.opening)"
      />
      <table class="w-full text-sm my-2">
        <thead>
          <tr class="text-left">
            <th class="py-1">
              Sumber
            </th>
            <th class="py-1 text-right">
              Masuk
            </th>
            <th class="py-1 text-right">
              Keluar
            </th>
            <th class="py-1 text-right">
              Bersih
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="[k, g] in flow.rows"
            :key="k"
            class="border-t border-pos"
          >
            <td class="py-1.5">
              {{ REF[k] ?? k }}
            </td>
            <td class="py-1.5 text-right num">
              {{ rupiah(g.masuk) }}
            </td>
            <td class="py-1.5 text-right num">
              {{ rupiah(g.keluar) }}
            </td>
            <td class="py-1.5 text-right num">
              {{ rupiah(g.masuk - g.keluar) }}
            </td>
          </tr>
        </tbody>
      </table>
      <KitRow
        k="Total masuk"
        :v="rupiah(flow.in)"
      />
      <KitRow
        k="Total keluar"
        :v="rupiah(-flow.out)"
      />
      <KitRow
        :k="`Saldo akhir ${cf.to}`"
        :v="rupiah(cf.opening + flow.in - flow.out)"
        strong
      />
      <p class="text-xs mt-2">
        Pindah kas ke bank tidak dihitung karena uangnya tetap milik usaha.
      </p>
    </KitPanel>

    <!-- Jurnal -->
    <template v-if="tab === 'jurnal'">
      <div class="flex flex-wrap gap-2 mb-3 print:hidden">
        <select
          v-model="filter"
          aria-label="Saring jenis"
          class="field !w-auto"
        >
          <option value="">
            Semua jenis
          </option>
          <option
            v-for="(t, k) in REF"
            :key="k"
            :value="k"
          >
            {{ t }}
          </option>
        </select>
        <button
          type="button"
          class="btn btn-main"
          @click="manual = { memo: '', lines: [blankLine(), blankLine()] }"
        >
          <UIcon
            name="i-lucide-plus"
            class="size-4"
          /> Jurnal manual
        </button>
      </div>
      <div class="space-y-2">
        <div
          v-for="j in shownJournals"
          :key="j.id"
          class="bg-white rounded-xl p-3 text-sm"
        >
          <p class="flex justify-between gap-2">
            <b>#{{ j.id }} {{ REF[j.ref_type] ?? j.ref_type }}{{ j.ref_id ? ` ${j.ref_id}` : '' }}</b><span>{{ j.business_day }}, {{ jam(j.occurred_at) }}{{ j.staff_name ? `, ${j.staff_name}` : '' }}</span>
          </p>
          <p
            v-if="j.memo"
            class="text-ink/80"
          >
            {{ j.memo }}
          </p>
          <table class="w-full mt-1">
            <thead class="sr-only">
              <tr>
                <th scope="col">
                  Akun
                </th>
                <th scope="col">
                  Debit
                </th>
                <th scope="col">
                  Kredit
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="l in j.lines"
                :key="l.id"
              >
                <td :class="l.credit ? 'pl-6' : ''">
                  {{ l.account }} {{ l.name }}
                </td>
                <td class="text-right num w-32">
                  {{ l.debit ? rupiah(l.debit) : '' }}
                </td>
                <td class="text-right num w-32">
                  {{ l.credit ? rupiah(l.credit) : '' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p
          v-if="journals && !shownJournals.length"
          class="text-sm"
        >
          Belum ada jurnal di rentang ini.
        </p>
      </div>
    </template>

    <!-- Buku besar -->
    <KitPanel
      v-if="tab === 'buku'"
      title="Buku besar"
    >
      <template #right>
        <select
          v-model="code"
          aria-label="Akun"
          class="field !w-auto"
        >
          <option
            v-for="a in accounts ?? []"
            :key="a.code"
            :value="a.code"
          >
            {{ a.code }} {{ a.name }}
          </option>
        </select>
      </template>
      <template v-if="ledger">
        <KitRow
          :k="`Saldo awal ${ledger.from}`"
          :v="rupiah(ledger.opening)"
        />
        <div class="overflow-x-auto">
          <table class="w-full text-sm my-2">
            <thead>
              <tr class="text-left">
                <th class="py-1">
                  Tanggal
                </th>
                <th class="py-1">
                  Keterangan
                </th>
                <th class="py-1 text-right">
                  Debit
                </th>
                <th class="py-1 text-right">
                  Kredit
                </th>
                <th class="py-1 text-right">
                  Saldo
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(l, i) in ledger.lines"
                :key="i"
                class="border-t border-pos"
              >
                <td class="py-1.5 whitespace-nowrap">
                  {{ l.day }}
                </td>
                <td class="py-1.5">
                  {{ l.memo || REF[l.ref_type] }}
                </td>
                <td class="py-1.5 text-right num">
                  {{ l.debit ? rupiah(l.debit) : '' }}
                </td>
                <td class="py-1.5 text-right num">
                  {{ l.credit ? rupiah(l.credit) : '' }}
                </td>
                <td class="py-1.5 text-right num">
                  {{ rupiah(l.balance) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <KitRow
          :k="`Saldo akhir ${ledger.to}`"
          :v="rupiah(ledger.closing)"
          strong
        />
      </template>
    </KitPanel>

    <!-- Daftar akun -->
    <template v-if="tab === 'akun'">
      <div class="flex justify-end mb-3">
        <button
          type="button"
          class="btn btn-main"
          @click="edit = { create: true, code: '6-', name: '', type: 'beban' }"
        >
          <UIcon
            name="i-lucide-plus"
            class="size-4"
          /> Tambah akun
        </button>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <KitPanel
          v-for="(rows, t) in groups"
          :key="t"
          :title="TYPE_NAME[t] ?? String(t)"
        >
          <div
            v-for="a in rows"
            :key="a.code"
            class="flex justify-between gap-2 py-1.5 border-t border-pos first:border-0 text-sm"
          >
            <span :class="a.active ? '' : 'line-through opacity-60'">{{ a.code }} {{ a.name }}<span
              v-if="a.system"
              class="text-xs"
            > (sistem)</span></span>
            <span class="flex gap-3"><span class="num">{{ rupiah(a.balance ?? 0) }}</span><button
              type="button"
              class="underline"
              @click="edit = { ...a }"
            >Ubah</button></span>
          </div>
        </KitPanel>
      </div>
    </template>

    <KitModal
      v-if="manual"
      title="Jurnal manual"
      wide
      @close="manual = null"
    >
      <KitErr :msg="err" />
      <p class="text-sm mb-3">
        Untuk koreksi dan transaksi yang tidak ada di menu lain, misalnya beli meja baru atau membayar pajak. Total debit harus sama dengan kredit.
      </p>
      <KitField label="Keterangan">
        <input
          v-model="manual.memo"
          class="field"
        >
      </KitField>
      <div class="space-y-2 mt-3">
        <div
          v-for="(l, i) in manual.lines"
          :key="i"
          class="grid grid-cols-[1fr_8rem_8rem_auto] gap-2"
        >
          <select
            v-model="l.account"
            aria-label="Akun"
            class="field"
          >
            <option value="">
              Pilih akun
            </option>
            <option
              v-for="a in (accounts ?? []).filter(x => x.active)"
              :key="a.code"
              :value="a.code"
            >
              {{ a.code }} {{ a.name }}
            </option>
          </select>
          <KitMoney
            v-model="l.debit"
            placeholder="Debit"
            aria-label="Debit"
          />
          <KitMoney
            v-model="l.credit"
            placeholder="Kredit"
            aria-label="Kredit"
          />
          <button
            type="button"
            aria-label="Hapus baris"
            class="btn btn-soft"
            :disabled="manual.lines.length <= 2"
            @click="manual.lines.splice(i, 1)"
          >
            <UIcon
              name="i-lucide-trash-2"
              class="size-4"
            />
          </button>
        </div>
      </div>
      <button
        type="button"
        class="btn btn-soft mt-2"
        @click="manual.lines.push(blankLine())"
      >
        <UIcon
          name="i-lucide-plus"
          class="size-4"
        /> Tambah baris
      </button>
      <p
        class="text-sm mt-3 font-semibold"
        :class="dSum === cSum && dSum ? 'text-bamboo' : 'text-red-dot'"
      >
        Debit {{ rupiah(dSum) }}, kredit {{ rupiah(cSum) }}{{ dSum !== cSum ? `, selisih ${rupiah(dSum - cSum)}` : '' }}
      </p>
      <button
        type="button"
        class="btn btn-main w-full mt-3"
        :disabled="dSum !== cSum || !dSum"
        @click="saveManual"
      >
        Simpan jurnal
      </button>
    </KitModal>

    <KitModal
      v-if="edit"
      :title="edit.create ? 'Tambah akun' : `Ubah ${edit.code}`"
      @close="edit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <template v-if="edit.create">
          <KitField
            label="Kode"
            hint="Format 6-123. Awalan 1 aset, 2 kewajiban, 3 modal, 4 pendapatan, 5 dan 6 beban."
          >
            <input
              v-model="edit.code"
              class="field num"
            >
          </KitField>
          <KitField label="Jenis">
            <select
              v-model="edit.type"
              class="field"
            >
              <option
                v-for="(t, k) in TYPE_NAME"
                :key="k"
                :value="k"
              >
                {{ t }}
              </option>
            </select>
          </KitField>
        </template>
        <KitField label="Nama">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <label
          v-if="!edit.create && !edit.system"
          class="flex gap-2 text-sm"
        ><input
          v-model="edit.active"
          type="checkbox"
        > Aktif</label>
        <button
          type="button"
          class="btn btn-main w-full"
          @click="saveAccount"
        >
          Simpan
        </button>
      </div>
    </KitModal>
  </div>
</template>
