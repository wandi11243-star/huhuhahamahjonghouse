<script setup lang="ts">
import type { Account, Line } from '~/utils/finance'
import { CODE_PREFIX, codeProblem, REF, suggestCode } from '~/utils/finance'
import { jam, rupiah } from '~/utils/format'

/** Catatan lengkap dengan istilah akuntansi: neraca, jurnal, buku besar, dan daftar akun. */
const props = defineProps<{ range: [string, string], today: string }>()

interface BS { assets: Line[], liabilities: Line[], equity: Line[], earnings: number, total_assets: number, total_liabilities: number, total_equity: number, balanced: boolean, deposit_check: { ledger: number, members: number } }
interface JournalRow { id: number, business_day: string, occurred_at: string, memo: string | null, ref_type: string, ref_id: string | number | null, staff_name: string | null, lines: { id: number, account: string, name: string, debit: number, credit: number }[] }
interface Ledger { from: string, to: string, opening: number, closing: number, lines: { day: string, memo: string | null, ref_type: string, debit: number, credit: number, balance: number }[] }
interface AccountEdit { create?: boolean, code: string, name: string, type: string, active?: boolean, system?: boolean }
interface ManualLine { account: string, debit: number | '', credit: number | '' }

const TABS = [['neraca', 'Neraca'], ['jurnal', 'Jurnal'], ['buku', 'Buku besar'], ['akun', 'Daftar akun']] as const
const TYPE_NAME: Record<string, string> = { aset: 'Aset', kewajiban: 'Kewajiban', modal: 'Modal', pendapatan: 'Pendapatan', beban: 'Beban' }

const { post } = useApi()
const tab = ref<typeof TABS[number][0]>('neraca')
const asOf = ref(props.today)
const q = computed(() => `from=${props.range[0]}&to=${props.range[1]}`)

const { data: accounts, reload: reloadAccounts } = usePoll<Account[]>('/pos/finance/accounts', 0)
const { data: bs } = usePoll<BS>(() => (tab.value === 'neraca' ? `/pos/finance/balance?to=${asOf.value}` : ''), 0)
const { data: journals, reload: reloadJournals } = usePoll<JournalRow[]>(() => (tab.value === 'jurnal' ? `/pos/finance/journals?${q.value}` : ''), 0)
const code = ref('1-100')
const { data: ledger } = usePoll<Ledger>(() => (tab.value === 'buku' ? `/pos/finance/ledger?account=${code.value}&${q.value}` : ''), 0)

const err = ref('')
async function act(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  try {
    await fn()
    return true
  }
  catch (x) {
    err.value = (x as Error).message
    return false
  }
}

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
const usedCodes = computed(() => (accounts.value ?? []).map(a => a.code))
function openAccount(e: AccountEdit): void {
  err.value = ''
  edit.value = e
}
const addAccount = () => openAccount({ create: true, code: suggestCode('beban', usedCodes.value), name: '', type: 'beban' })
/** Ganti jenis: kode ikut diganti, kecuali angka depannya memang sudah cocok. */
function typeChanged(): void {
  const e = edit.value
  if (e && !CODE_PREFIX[e.type]?.includes(e.code[0] ?? '')) {
    e.code = suggestCode(e.type, usedCodes.value)
  }
}
async function saveAccount(): Promise<void> {
  const e = edit.value
  if (e?.create) {
    e.code = e.code.trim()
    err.value = codeProblem(e.code, e.type, TYPE_NAME[e.type] ?? '', usedCodes.value)
    if (err.value) {
      return
    }
  }
  if (e && await act(() => post('/pos/finance/accounts', { create: e.create, code: e.code, name: e.name, type: e.type, active: e.active !== false }))) {
    edit.value = null
    await reloadAccounts()
  }
}
</script>

<template>
  <div>
    <p class="mb-4 rounded-2xl border-l-8 border-blue-dot bg-white px-4 py-3">
      Bagian ini memakai istilah akuntansi, untuk akuntan atau urusan pajak. Untuk sehari-hari cukup lihat <b>Untung rugi</b> dan <b>Uang masuk & keluar</b>.
    </p>
    <KitTabs
      v-model="tab"
      :items="TABS"
    />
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
      <KitSkel
        v-if="!bs"
        :count="6"
      />
      <template v-else>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <KitPanel
            title="Aset"
            tone="green"
            icon="i-lucide-landmark"
          >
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
          <KitPanel
            title="Kewajiban dan modal"
            tone="gold"
            icon="i-lucide-scale"
          >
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
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <p
            class="rounded-xl p-3"
            :class="bs.balanced ? 'bg-felt text-tile' : 'bg-cinnabar text-white'"
          >
            <b>{{ bs.balanced ? 'Neraca seimbang.' : 'Neraca tidak seimbang.' }}</b> {{ bs.balanced ? 'Aset sama dengan kewajiban ditambah modal.' : 'Hubungi pembuat sistem.' }}
          </p>
          <p
            class="rounded-xl p-3"
            :class="bs.deposit_check.ledger === bs.deposit_check.members ? 'bg-felt text-tile' : 'bg-cinnabar text-white'"
          >
            <b>Deposit member {{ bs.deposit_check.ledger === bs.deposit_check.members ? 'cocok' : 'tidak cocok' }}.</b> Buku {{ rupiah(bs.deposit_check.ledger) }}, saldo semua kartu {{ rupiah(bs.deposit_check.members) }}.
          </p>
        </div>
      </template>
    </template>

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
          class="bg-white rounded-xl border-l-4 border-blue-dot p-3 text-sm"
        >
          <p class="flex flex-wrap justify-between gap-2">
            <b class="text-base">#{{ j.id }} {{ REF[j.ref_type] ?? j.ref_type }}{{ j.ref_id ? ` ${j.ref_id}` : '' }}</b><span>{{ j.business_day }}, {{ jam(j.occurred_at) }}{{ j.staff_name ? `, ${j.staff_name}` : '' }}</span>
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
      tone="blue"
    >
      <template #right>
        <select
          v-model="code"
          aria-label="Akun"
          class="field !w-auto text-ink"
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
      <KitSkel
        v-if="!ledger"
        :count="6"
      />
      <template v-else>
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
                class="odd:bg-pos"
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
          @click="addAccount"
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
          tone="green"
        >
          <div
            v-for="a in rows"
            :key="a.code"
            class="flex justify-between gap-2 py-1.5 rounded-lg px-2 odd:bg-pos"
          >
            <span :class="a.active ? '' : 'line-through opacity-60'">{{ a.code }} {{ a.name }}<span
              v-if="a.system"
              class="text-xs"
            > (sistem)</span></span>
            <span class="flex gap-3"><span class="num">{{ rupiah(a.balance ?? 0) }}</span><button
              type="button"
              class="btn btn-xs btn-line"
              @click="openAccount({ ...a })"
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
          <KitField label="Jenis">
            <select
              v-model="edit.type"
              class="field"
              @change="typeChanged"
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
          <KitField
            label="Kode"
            :hint="`Sudah diisi otomatis dengan kode yang belum dipakai. Kalau mau diganti: 1 angka, tanda strip, lalu 3 angka. Contoh: ${suggestCode(edit.type, usedCodes)}.`"
          >
            <input
              v-model="edit.code"
              class="field num"
              maxlength="8"
            >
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
