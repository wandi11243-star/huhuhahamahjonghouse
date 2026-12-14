<script setup lang="ts">
import { jam, rupiah } from '~/utils/format'

/** Shift kasir: modal laci saat buka, hitung uang saat tutup. Dipakai di halaman Staf dan Tutup kasir, sama dengan ShiftCard versi lama. */
interface MyShift {
  open: boolean
  expected?: number
  cash_moves?: number
  shift?: { id: number, opened_at: string, opening_cash: number }
  payments?: { method: string, n: number, amount: number }[]
}

const emit = defineEmits<{ changed: [] }>()
const { post } = useApi()
const { data, reload } = usePoll<MyShift>('/pos/shifts/me', 15000)
const cash = ref<number | ''>('')
const note = ref('')
const res = ref<{ expected: number, counted: number, diff: number } | null>(null)
const err = ref('')
const diff = computed(() => (cash.value === '' ? null : cash.value - (data.value?.expected ?? 0)))

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
    await reload()
    emit('changed')
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const open = () => act(async () => {
  await post('/pos/shifts/open', { opening_cash: Number(cash.value) || 0 })
  res.value = null
  cash.value = ''
})
const close = () => act(async () => {
  res.value = await post<{ expected: number, counted: number, diff: number }>('/pos/shifts/close', { counted: Number(cash.value), note: note.value || undefined })
  cash.value = ''
  note.value = ''
})
</script>

<template>
  <KitPanel
    v-if="data && !data.open"
    title="Shift kasir"
  >
    <KitErr :msg="err" />
    <p
      v-if="res"
      class="rounded-lg p-3 text-sm font-semibold mb-3"
      :class="res.diff ? 'bg-gold' : 'bg-bamboo text-white'"
    >
      Shift ditutup. Seharusnya {{ rupiah(res.expected) }}, dihitung {{ rupiah(res.counted) }}{{ res.diff ? `, selisih ${rupiah(res.diff)}` : ', pas' }}.
    </p>
    <p class="text-sm mb-2">
      Hitung uang di laci sebelum mulai melayani.
    </p>
    <KitField label="Modal laci">
      <KitMoney
        v-model="cash"
        label="Modal laci"
      />
    </KitField>
    <button
      type="button"
      class="btn btn-main w-full mt-3"
      @click="open"
    >
      <UIcon
        name="i-lucide-log-in"
        class="size-4"
      /> Buka shift
    </button>
  </KitPanel>
  <KitPanel
    v-else-if="data?.open"
    title="Shift kasir"
  >
    <template #right>
      <KitPill tone="green">
        sejak {{ jam(data.shift?.opened_at) }}
      </KitPill>
    </template>
    <KitErr :msg="err" />
    <KitRow
      k="Modal laci"
      :v="rupiah(data.shift?.opening_cash)"
    />
    <KitRow
      k="Uang tunai masuk dan keluar"
      :v="rupiah(data.cash_moves)"
    />
    <KitRow
      k="Seharusnya di laci"
      :v="rupiah(data.expected)"
      strong
    />
    <p
      v-if="data.payments?.length"
      class="text-xs text-ink/60 mt-1"
    >
      {{ data.payments.map(p => `${p.method} ${p.n}x ${rupiah(Number(p.amount))}`).join(', ') }}
    </p>
    <div class="border-t border-pos mt-3 pt-3 space-y-2">
      <KitField label="Uang dihitung saat tutup">
        <KitMoney
          v-model="cash"
          label="Uang dihitung"
        />
      </KitField>
      <template v-if="diff !== null && diff !== 0">
        <p class="text-sm font-semibold text-red-dot">
          Selisih {{ rupiah(diff) }}. Isi catatan.
        </p>
        <input
          v-model="note"
          aria-label="Catatan selisih"
          class="field"
          placeholder="Misalnya kembalian kurang ke meja 3"
        >
      </template>
      <button
        type="button"
        class="btn btn-main w-full"
        :disabled="cash === ''"
        @click="close"
      >
        <UIcon
          name="i-lucide-log-out"
          class="size-4"
        /> Tutup shift
      </button>
    </div>
  </KitPanel>
</template>
