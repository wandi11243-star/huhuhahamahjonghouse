<script setup lang="ts">
import { periodText } from '~/utils/finance'
import { todayKey } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff' })

/** Laporan penjualan dan pembukuan dalam satu halaman. Tanggal yang dipilih berlaku untuk semua bagian. */
const PARTS = [
  { key: 'penjualan', label: 'Penjualan', note: 'Omzet, meja, menu, tagihan', icon: 'i-lucide-bar-chart-3' },
  { key: 'untung', label: 'Untung rugi', note: 'Sisa uang setelah semua biaya', icon: 'i-lucide-trending-up', owner: true },
  { key: 'arus', label: 'Uang masuk & keluar', note: 'Isi laci dan bank', icon: 'i-lucide-arrow-left-right', owner: true },
  { key: 'catat', label: 'Catat biaya', note: 'Gaji, listrik, sewa, modal', icon: 'i-lucide-pencil' },
  { key: 'akuntan', label: 'Untuk akuntan', note: 'Neraca, jurnal, buku besar', icon: 'i-lucide-book-open', owner: true },
]

const route = useRoute()
const { staffStatus } = useSession()
const { ownerCan } = useAccess()
const isOwner = computed(() => ownerCan('laporan', 1))
const today = computed(() => staffStatus.value?.today || todayKey())
const parts = computed(() => PARTS.filter(p => isOwner.value || !p.owner))
const part = computed(() => parts.value.find(p => p.key === route.query.bagian)?.key ?? 'penjualan')
const open = (key: string) => navigateTo({ path: '/pos/laporan', query: key === 'penjualan' ? {} : { bagian: key } })
// Pemilik mulai dari bulan berjalan supaya untung rugi ada isinya. Kasir hanya melihat hari ini.
const range = ref<[string, string]>([isOwner.value ? `${today.value.slice(0, 7)}-01` : today.value, today.value])

function print(): void {
  window.print()
}
</script>

<template>
  <div class="print-area">
    <KitTitle :sub="part === 'catat' ? 'Penjualan, deposit, dan belanja sudah tercatat otomatis. Di sini cukup catat sisanya.' : periodText(range[0], range[1])">
      Laporan & keuangan
      <template #right>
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
      class="mb-4 grid grid-cols-2 gap-2 print:hidden"
      :class="isOwner ? 'md:grid-cols-3 xl:grid-cols-5' : ''"
      role="tablist"
      aria-label="Bagian laporan"
    >
      <button
        v-for="p in parts"
        :key="p.key"
        type="button"
        role="tab"
        :aria-selected="part === p.key"
        class="flex min-w-0 items-center gap-2 rounded-2xl border-2 p-3 text-left max-md:last:odd:col-span-2 md:flex-col md:items-start md:gap-1"
        :class="part === p.key ? 'border-felt bg-felt text-tile' : 'border-line bg-white hover:border-felt'"
        @click="open(p.key)"
      >
        <UIcon
          :name="p.icon"
          class="size-6 shrink-0"
          :class="part === p.key ? 'text-gold' : 'text-felt'"
        />
        <b class="text-base leading-tight sm:text-lg">{{ p.label }}</b>
        <span class="hidden text-sm leading-snug md:block">{{ p.note }}</span>
      </button>
    </div>

    <div
      v-if="part !== 'catat'"
      class="mb-4"
    >
      <KitRange
        v-model="range"
        :today="today"
        :owner="isOwner"
      />
    </div>

    <LaporanPenjualan
      v-if="part === 'penjualan'"
      :range="range"
      :owner="isOwner"
      :today="today"
    />
    <LaporanUntung
      v-else-if="part === 'untung'"
      :range="range"
      @catat="open('catat')"
    />
    <LaporanArus
      v-else-if="part === 'arus'"
      :range="range"
    />
    <LaporanCatat
      v-else-if="part === 'catat'"
      :owner="isOwner"
      :today="today"
    />
    <LaporanAkuntan
      v-else
      :range="range"
      :today="today"
    />
  </div>
</template>
