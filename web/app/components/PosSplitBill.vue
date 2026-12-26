<script setup lang="ts">
import { durasi, jam, rupiah } from '~/utils/format'
import { currentPeople, dueShares, fromClock, groupSitters, leftAt, minutesOf, paidBy, toClock } from '~/utils/split'
import type { PaidShare, Sitter, SplitPerson, SplitState } from '~/utils/split'

export interface SplitPay { name: string, memberId: number | null, amount: number }

/**
 * Bagi tagihan menurut lama duduk. Orangnya dari catatan kursi, dan kasir bisa menambah yang tidak scan.
 * Tiap orang bisa membayar bagiannya kapan saja, atau satu orang melunasi sisanya.
 */
const props = defineProps<{
  state: SplitState | null
  sitters: Sitter[]
  paid: PaidShare[]
  memberName: string | null
  memberId: number | null
  start: number
  end: number
  running: boolean
  money: boolean
  canClose: boolean
  total: number
  table: number
  items: { id: number, name: string, amount: number }[]
  locked?: boolean
}>()
const emit = defineEmits<{ close: [], save: [state: SplitState | null], pay: [row: SplitPay], payEach: [rows: SplitPay[]], payRest: [], refund: [id: number] }>()

const MAX = 10
const fresh = (state: SplitState | null): SplitPerson[] => currentPeople(state, props.sitters, props.start, props.paid, { name: props.memberName ?? '', memberId: props.memberId })
const people = ref<SplitPerson[]>(fresh(props.state))
const owners = ref<Record<number, number>>({ ...props.state?.owners })
const edited = ref(!!props.state)

function keep(): void {
  edited.value = true
  emit('save', {
    people: people.value.map(p => ({ ...toRaw(p), spans: p.spans.map(s => [...s] as [number, number | null]) })),
    owners: { ...owners.value },
    seen: groupSitters(props.sitters, props.start).map(p => p.key!),
  })
}
function reset(): void {
  edited.value = false
  people.value = fresh(null)
  owners.value = {}
  emit('save', null)
}

const dues = computed(() => dueShares(people.value, {
  start: props.start, end: props.end, total: props.total, table: props.table,
  items: props.items.map(i => ({ amount: i.amount, owner: owners.value[i.id] ?? null })),
}, props.paid))
const paidTotal = computed(() => props.paid.reduce((a, x) => a + x.amount, 0))
const rest = computed(() => props.total - paidTotal.value)
const first = (p: SplitPerson): number => Math.max(props.start, Math.min(...p.spans.map(s => s[0])))
const backwards = (p: SplitPerson): boolean => {
  const l = leftAt(p)
  return l !== null ? l <= first(p) : props.end < first(p)
}

function setFrom(p: SplitPerson, v: string): void {
  if (v) {
    p.spans = [[fromClock(v, props.start), leftAt(p)]]
    p.edited = true
    keep()
  }
}
function setTo(p: SplitPerson, v: string): void {
  p.spans = [[first(p), v ? fromClock(v, props.start) : null]]
  p.edited = true
  keep()
}
function add(): void {
  people.value.push({ name: `Pemain ${people.value.length + 1}`, memberId: null, spans: [[props.start, null]] })
  keep()
}
function remove(i: number): void {
  people.value.splice(i, 1)
  // Nomor orang bergeser: pesanan milik yang dihapus kembali dibagi rata.
  owners.value = Object.fromEntries(Object.entries(owners.value).filter(([, o]) => o !== i).map(([k, o]) => [k, o > i ? o - 1 : o]))
  keep()
}
function setOwner(id: number, v: string): void {
  owners.value = Object.fromEntries(Object.entries({ ...owners.value, [id]: v === '' ? -1 : Number(v) }).filter(([, o]) => o >= 0))
  keep()
}
const problem = computed(() => {
  const names = people.value.map(p => p.name.trim().toLowerCase())
  if (names.includes('')) {
    return 'Isi semua nama dulu.'
  }
  if (new Set(names).size < names.length) {
    return 'Ada dua nama yang sama. Bedakan dulu supaya pembayarannya tidak tertukar.'
  }
  return people.value.some(backwards) ? 'Betulkan jam yang merah dulu.' : ''
})
const row = (i: number): SplitPay => ({ name: people.value[i]!.name.trim(), memberId: people.value[i]!.memberId, amount: dues.value[i]?.due ?? 0 })
const unpaid = computed(() => people.value.map((_, i) => row(i)).filter(r => r.amount > 0))
function payOne(i: number): void {
  keep()
  emit('pay', row(i))
}
function payEach(): void {
  keep()
  emit('payEach', unpaid.value)
}
</script>

<template>
  <KitModal
    title="Bagi menurut lama duduk"
    wide
    @close="emit('close')"
  >
    <div
      :inert="locked"
      :class="{ 'opacity-60': locked }"
    >
      <p class="text-sm">
        Sewa meja dibagi di antara yang sedang duduk pada waktu itu. Tiap orang bisa bayar bagiannya sendiri, atau satu orang bayar semuanya.
      </p>
      <ul class="mt-4 space-y-3">
        <li
          v-for="(p, i) in people"
          :key="i"
          class="rounded-xl border-2 border-pos p-3"
        >
          <div class="flex items-center gap-2">
            <input
              v-model="p.name"
              :aria-label="`Nama orang ${i + 1}`"
              maxlength="64"
              class="field field-sm min-w-0 flex-1 font-bold"
              :disabled="!!dues[i]?.paid"
              @change="keep"
            >
            <b
              class="num min-w-24 text-right text-lg"
              :aria-label="`Bagian ${p.name}`"
            >{{ rupiah(dues[i]?.share ?? 0) }}</b>
            <button
              type="button"
              class="grid size-10 place-items-center text-red-dot disabled:opacity-30"
              :aria-label="`Hapus ${p.name}`"
              :disabled="people.length < 2 || !!dues[i]?.paid"
              @click="remove(i)"
            >
              <UIcon
                name="i-lucide-x"
                class="size-5"
              />
            </button>
          </div>
          <div class="mt-2 flex flex-wrap items-end gap-3">
            <KitField label="Datang">
              <input
                type="time"
                class="field field-sm num"
                :value="toClock(first(p))"
                @change="setFrom(p, ($event.target as HTMLInputElement).value)"
              >
            </KitField>
            <KitField label="Pulang">
              <input
                type="time"
                class="field field-sm num"
                :value="leftAt(p) === null ? (running ? '' : toClock(end)) : toClock(Math.min(leftAt(p)!, end))"
                @change="setTo(p, ($event.target as HTMLInputElement).value)"
              >
            </KitField>
            <p
              class="pb-2 text-sm"
              :class="backwards(p) ? 'font-semibold text-red-dot' : 'text-ink/70'"
            >
              {{ backwards(p) ? 'Jam pulang harus setelah jam datang' : `Duduk ${durasi(minutesOf(p, start, end))}` }}{{ running && leftAt(p) === null ? ', masih duduk' : '' }}
            </p>
          </div>
          <p
            v-for="x in paidBy(p, paid)"
            :key="x.id"
            class="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-pos px-3 py-2 text-sm"
          >
            <span class="font-semibold text-bamboo">Sudah bayar {{ rupiah(x.amount) }}, jam {{ jam(x.at) }}</span>
            <button
              v-if="money"
              type="button"
              class="btn btn-xs btn-danger"
              :aria-label="`Kembalikan uang ${p.name}`"
              @click="emit('refund', x.id)"
            >
              Kembalikan
            </button>
          </p>
          <button
            v-if="money && (dues[i]?.due ?? 0) > 0"
            type="button"
            class="btn btn-main mt-2 w-full py-2"
            :disabled="!!problem"
            @click="payOne(i)"
          >
            {{ p.name }} bayar {{ rupiah(dues[i]!.due) }}
          </button>
        </li>
      </ul>
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          class="btn btn-soft py-2 text-sm"
          :disabled="people.length >= MAX"
          @click="add"
        >
          <UIcon
            name="i-lucide-plus"
            class="size-4"
          /> Tambah orang
        </button>
        <button
          v-if="edited"
          type="button"
          class="btn btn-soft py-2 text-sm"
          @click="reset"
        >
          Kembalikan ke catatan meja
        </button>
      </div>

      <div
        v-if="items.length"
        class="mt-5"
      >
        <h3 class="font-bold">
          Pesanan milik siapa?
        </h3>
        <ul>
          <li
            v-for="x in items"
            :key="x.id"
            class="flex items-center justify-between gap-3 py-2"
          >
            <span class="min-w-0 text-sm">{{ x.name }}<span class="num block text-ink/70">{{ rupiah(x.amount) }}</span></span>
            <select
              class="field field-sm !w-44"
              :aria-label="`Pemilik ${x.name}`"
              :value="owners[x.id] ?? ''"
              @change="setOwner(x.id, ($event.target as HTMLSelectElement).value)"
            >
              <option value="">
                Dibagi rata
              </option>
              <option
                v-for="(p, i) in people"
                :key="i"
                :value="i"
              >
                {{ p.name }}
              </option>
            </select>
          </li>
        </ul>
      </div>

      <div class="num mt-4 border-t border-pos pt-3">
        <p
          v-if="paidTotal"
          class="flex justify-between text-sm"
        >
          <span>Sudah dibayar</span><span>{{ rupiah(paidTotal) }} dari {{ rupiah(total) }}</span>
        </p>
        <p class="flex justify-between text-lg font-bold">
          <span>{{ rest < 0 ? 'Kelebihan bayar' : paidTotal ? 'Sisa' : 'Total' }}{{ running ? ' sementara' : '' }}</span><span>{{ rupiah(Math.abs(rest)) }}</span>
        </p>
      </div>
      <p
        v-if="problem"
        class="mt-2 font-semibold text-red-dot"
      >
        {{ problem }}
      </p>
      <p
        v-if="rest < 0"
        class="mt-2 rounded-lg bg-gold p-3 text-sm font-semibold"
      >
        Yang dibayar lebih besar dari tagihan. Tekan Kembalikan di salah satu orang, lalu catat lagi nominalnya.
      </p>
      <p
        v-else-if="running"
        class="mt-2 rounded-lg bg-pos p-3 text-sm"
      >
        Meja masih jalan. Yang bayar sekarang dihitung pulang saat ini. Kalau satu orang mau bayar semuanya, hentikan waktu meja dulu.
      </p>
      <div
        v-else-if="canClose && rest > 0"
        class="mt-3 grid gap-2 sm:grid-cols-2"
      >
        <button
          type="button"
          class="btn btn-main py-3"
          @click="emit('payRest')"
        >
          Satu orang bayar {{ paidTotal ? 'sisanya' : 'semua' }}
        </button>
        <button
          v-if="unpaid.length > 1"
          type="button"
          class="btn btn-gold py-3"
          :disabled="!!problem"
          @click="payEach"
        >
          Catat {{ unpaid.length }} orang sekaligus
        </button>
      </div>
    </div>
  </KitModal>
</template>
