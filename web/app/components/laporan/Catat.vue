<script setup lang="ts">
import type { Account } from '~/utils/finance'
import { rupiah } from '~/utils/format'
import { addDay } from '~/utils/range'

/** Catat uang keluar atau masuk di luar penjualan. Kasir hanya bisa mencatat biaya. */
const props = defineProps<{ owner: boolean, today: string }>()
const { post } = useApi()
const { data: accounts } = usePoll<Account[]>('/pos/finance/accounts', 0)

const TYPES: [string, string, string][] = [
  ['biaya', 'Bayar biaya', 'Gaji, listrik, sewa, gas, sabun, dan pengeluaran rutin lain.'],
  ['modal', 'Setor modal', 'Uang pribadi pemilik masuk ke usaha.'],
  ['prive', 'Ambil uang pemilik', 'Pemilik mengambil uang usaha untuk keperluan pribadi.'],
  ['pindah', 'Pindah kas dan bank', 'Setor tunai ke bank, atau tarik dari bank ke laci.'],
  ['pendapatan', 'Pendapatan lain', 'Uang masuk di luar penjualan, misalnya sewa tempat untuk acara.'],
]
/** Akun beban lain-lain: nama biayanya diketik sendiri. */
const OTHER_EXPENSE = '6-900'
const HIDDEN_EXPENSE = ['5-100', '5-200', '6-700', '6-800', '6-950']

const err = ref('')
const msg = ref('')
const busy = ref(false)
const list = useTemplateRef<{ reload: () => Promise<void> }>('list')
const f = reactive({ type: 'biaya', account: '', name: '', amount: '' as number | '', method: 'tunai', direction: 'ke_bank', memo: '' })
const types = computed(() => (props.owner ? TYPES : TYPES.slice(0, 1)))
const beban = computed(() => (accounts.value ?? []).filter(a => a.type === 'beban' && a.active && !HIDDEN_EXPENSE.includes(a.code)))
const incoming = computed(() => f.type === 'modal' || f.type === 'pendapatan')
const isOther = computed(() => f.type === 'biaya' && f.account === OTHER_EXPENSE)
const ready = computed(() => Boolean(f.amount) && (!isOther.value || f.name.trim().length >= 3))
async function submit(): Promise<void> {
  if (busy.value) return
  busy.value = true
  const amount = Number(f.amount)
  const label = isOther.value ? f.name.trim() : types.value.find(t => t[0] === f.type)?.[1] ?? ''
  err.value = ''
  msg.value = ''
  try {
    await post('/pos/finance/cash', { ...f, amount, account: f.account || undefined, name: isOther.value ? f.name.trim() : undefined })
    msg.value = `${label} ${rupiah(amount)} tercatat.`
    f.amount = ''
    f.memo = ''
    f.name = ''
    await list.value?.reload()
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4">
      <KitPanel
        title="1. Uang apa?"
        tone="green"
        icon="i-lucide-list-checks"
      >
        <div class="space-y-2">
          <button
            v-for="[k, t, d] in types"
            :key="k"
            type="button"
            class="w-full text-left rounded-xl p-3 border-2"
            :class="f.type === k ? 'border-felt bg-felt text-tile' : 'border-line bg-white'"
            @click="f.type = k"
          >
            <b class="text-lg">{{ t }}</b><span class="block text-sm opacity-85">{{ d }}</span>
          </button>
        </div>
      </KitPanel>
      <KitPanel
        title="2. Berapa dan dari mana?"
        tone="gold"
        icon="i-lucide-pencil"
      >
        <KitErr :msg="err" />
        <KitErr
          :msg="msg"
          ok
        />
        <div class="space-y-3">
          <KitField
            v-if="f.type === 'biaya'"
            label="Untuk biaya apa"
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
          <KitField
            v-if="isOther"
            label="Nama biaya"
            hint="Contoh: parkir, sumbangan RT, fotokopi."
          >
            <input
              v-model="f.name"
              class="field"
              maxlength="40"
            >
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
            :label="isOther ? 'Keterangan (boleh kosong)' : 'Keterangan'"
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
            :disabled="!ready || busy"
            @click="submit"
          >
            {{ busy ? 'Memproses…' : 'Simpan transaksi' }}
          </button>
          <p class="text-sm">
            Simpan nota atau foto bukti di map harian. {{ owner ? 'Kalau salah catat, tekan Hapus di daftar bawah.' : 'Kalau salah catat, minta pemilik menghapusnya.' }}
          </p>
        </div>
      </KitPanel>
    </div>
    <section
      v-if="owner"
      class="mt-6"
    >
      <h2 class="mb-2 text-xl font-bold">
        Catatan 90 hari terakhir
      </h2>
      <LaporanJurnal
        ref="list"
        own
        :from="addDay(today, -90)"
        :to="today"
      />
    </section>
  </div>
</template>
