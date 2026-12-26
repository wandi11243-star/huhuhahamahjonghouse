<script setup lang="ts">
import type { Line } from '~/utils/finance'
import { periodText } from '~/utils/finance'
import { rupiah } from '~/utils/format'
import { downloadCsv } from '~/utils/range'

/** Untung atau rugi satu periode, dibaca dari atas: pendapatan, dikurangi modal barang, dikurangi biaya. */
const props = defineProps<{ range: [string, string] }>()
defineEmits<{ catat: [] }>()

interface PL { from: string, to: string, total_revenue: number, total_cogs: number, gross: number, total_opex: number, net: number, revenue: Line[], cogs: Line[], opex: Line[], other_expenses: { name: string, balance: number }[] }

const { data: pl, error } = usePoll<PL>(() => `/pos/finance/pl?from=${props.range[0]}&to=${props.range[1]}`, 0)
const OTHER_EXPENSE = '6-900'
const nonZero = (rows: Line[]): Line[] => rows.filter(r => r.balance)
const margin = computed(() => (pl.value?.total_revenue ? Math.round((pl.value.net / pl.value.total_revenue) * 100) : null))
function plCsv(): void {
  const p = pl.value
  if (p) {
    downloadCsv(`laba-rugi-${p.from}-${p.to}.csv`, [['Akun', 'Nama', 'Saldo'], ...[...p.revenue, ...p.cogs, ...p.opex].map(r => [r.code, r.name, r.balance]), ['', 'Laba bersih', p.net]])
  }
}
</script>

<template>
  <KitErr :msg="error?.message" />
  <KitSkel
    v-if="!pl && !error"
    kind="page"
    label="Memuat laporan"
  />
  <div
    v-if="pl"
    class="space-y-4"
  >
    <KitSpot
      big
      :label="pl.net >= 0 ? 'Untung bersih' : 'Rugi'"
      :value="rupiah(Math.abs(pl.net))"
      :tone="pl.net >= 0 ? 'green' : 'red'"
      :icon="pl.net >= 0 ? 'i-lucide-trending-up' : 'i-lucide-trending-down'"
    >
      <p class="mt-2 text-base">
        {{ periodText(pl.from, pl.to) }}.
        <template v-if="margin !== null && pl.net >= 0">
          Dari tiap Rp100 pendapatan, Rp{{ margin }} jadi untung.
        </template>
      </p>
    </KitSpot>

    <p
      v-if="!pl.total_opex"
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-gold px-4 py-3 font-semibold"
    >
      <UIcon
        name="i-lucide-triangle-alert"
        class="size-6 shrink-0"
      />
      <span class="min-w-0 flex-1 basis-56">Belum ada biaya yang dicatat di periode ini. Gaji, sewa, dan listrik belum dikurangi, jadi angka di atas lebih besar dari aslinya.</span>
      <button
        type="button"
        class="btn bg-white print:hidden"
        @click="$emit('catat')"
      >
        Catat biaya
      </button>
    </p>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <KitPanel
        title="Uang dari jualan"
        tone="green"
        icon="i-lucide-arrow-down-left"
      >
        <KitRow
          v-for="r in nonZero(pl.revenue)"
          :key="r.code"
          :k="r.name"
          :v="rupiah(r.balance)"
        />
        <KitRow
          k="Total pendapatan"
          :v="rupiah(pl.total_revenue)"
          strong
          tone="green"
        />
      </KitPanel>
      <KitPanel
        title="Modal barang yang terjual"
        tone="gold"
        icon="i-lucide-boxes"
      >
        <KitRow
          v-for="r in nonZero(pl.cogs)"
          :key="r.code"
          :k="r.name"
          :v="rupiah(r.balance)"
        />
        <KitRow
          k="Total modal barang"
          :v="rupiah(pl.total_cogs)"
          strong
        />
        <p class="text-sm mt-2">
          Sisa setelah modal barang (laba kotor): <b class="num">{{ rupiah(pl.gross) }}</b>
        </p>
      </KitPanel>
      <KitPanel
        title="Biaya menjalankan usaha"
        tone="red"
        icon="i-lucide-arrow-up-right"
      >
        <template
          v-for="r in nonZero(pl.opex)"
          :key="r.code"
        >
          <KitRow
            :k="r.name"
            :v="rupiah(r.balance)"
          />
          <div
            v-if="r.code === OTHER_EXPENSE && pl.other_expenses.length"
            class="mb-1 pl-4"
          >
            <KitRow
              v-for="x in pl.other_expenses"
              :key="x.name"
              :k="x.name"
              :v="rupiah(x.balance)"
              muted
            />
          </div>
        </template>
        <KitRow
          k="Total biaya"
          :v="rupiah(pl.total_opex)"
          strong
          tone="red"
        />
      </KitPanel>
    </div>

    <KitPanel
      title="Cara membaca"
      tone="blue"
      icon="i-lucide-circle-help"
      class="print:hidden"
    >
      <ul class="list-disc space-y-2 pl-5">
        <li>Untung bersih = uang dari jualan, dikurangi modal barang, dikurangi biaya.</li>
        <li>Makanan tetangga hanya dihitung komisinya, karena sisanya milik tetangga.</li>
        <li>Isi deposit belum dihitung sebagai pendapatan sampai dipakai bermain atau belanja.</li>
        <li>Diskon dan tukar poin mengurangi pendapatan. Bonus deposit dicatat sebagai biaya promosi.</li>
      </ul>
    </KitPanel>
    <button
      type="button"
      class="btn btn-soft print:hidden"
      @click="plCsv"
    >
      <UIcon
        name="i-lucide-download"
        class="size-4"
      /> Unduh Excel (CSV)
    </button>
  </div>
</template>
