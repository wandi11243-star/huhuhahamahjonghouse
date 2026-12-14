<script setup lang="ts">
import { periodText, REF } from '~/utils/finance'
import { rupiah } from '~/utils/format'

/** Uang di laci dan bank: berapa di awal, masuk, keluar, dan sisa di akhir periode. */
const props = defineProps<{ range: [string, string] }>()

interface Cashflow { from: string, to: string, opening: number, rows: { ref_type: string, account: string, masuk: number, keluar: number }[] }

const { data: cf, error } = usePoll<Cashflow>(() => `/pos/finance/cashflow?from=${props.range[0]}&to=${props.range[1]}`, 0)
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
const closing = computed(() => (cf.value?.opening ?? 0) + flow.value.in - flow.value.out)
</script>

<template>
  <KitErr :msg="error?.message" />
  <p
    v-if="!cf && !error"
    role="status"
    class="text-ink/70"
  >
    Memuat laporan…
  </p>
  <div
    v-if="cf"
    class="space-y-4"
  >
    <div class="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-3">
      <KitSpot
        label="Uang di awal"
        :value="rupiah(cf.opening)"
        icon="i-lucide-flag"
      />
      <KitSpot
        label="Uang masuk"
        :value="rupiah(flow.in)"
        tone="green"
        icon="i-lucide-arrow-down-left"
      />
      <KitSpot
        label="Uang keluar"
        :value="rupiah(flow.out)"
        tone="red"
        icon="i-lucide-arrow-up-right"
      />
      <KitSpot
        label="Uang di akhir"
        :value="rupiah(closing)"
        :sub="closing < 0 ? 'Minus karena modal awal atau setoran belum dicatat.' : undefined"
        tone="gold"
        icon="i-lucide-wallet"
      />
    </div>
    <KitPanel
      title="Dari mana dan ke mana"
      tone="blue"
      icon="i-lucide-arrow-left-right"
    >
      <p
        v-if="!flow.rows.length"
        class="py-2"
      >
        Belum ada uang masuk atau keluar di periode ini.
      </p>
      <ul>
        <li
          v-for="[k, g] in flow.rows"
          :key="k"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-3 py-2.5 odd:bg-pos"
        >
          <b>{{ REF[k] ?? k }}</b>
          <span class="num flex flex-wrap gap-x-4 font-bold">
            <span
              v-if="g.masuk"
              class="text-jade-deep"
            >+ {{ rupiah(g.masuk) }}</span>
            <span
              v-if="g.keluar"
              class="text-cinnabar"
            >− {{ rupiah(g.keluar) }}</span>
          </span>
        </li>
      </ul>
      <p class="text-sm mt-3">
        {{ periodText(cf.from, cf.to) }}. Uang di laci dan di bank digabung. Memindahkan uang dari laci ke bank tidak dihitung, karena uangnya tetap milik usaha.
      </p>
    </KitPanel>
  </div>
</template>
