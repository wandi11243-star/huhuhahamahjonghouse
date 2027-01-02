<script setup lang="ts">
import type { OptionProduct } from '~/components/OptionSheet.vue'
import { rupiah } from '~/utils/format'

/** Pilih menu: cari, kategori, lalu ketuk. Dipakai tagihan dan pesanan tanpa meja. */
export interface MenuProduct extends OptionProduct { category: string, photo: string | null, partner_id: number | null, partner_name: string | null, icon: string | null, sold_out: boolean, stock: number | null, low_stock: number }

const props = defineProps<{ products: MenuProduct[], extra?: string }>()
const emit = defineEmits<{ pick: [product: MenuProduct] }>()
const cat = ref('Semua')
const q = ref('')
const catOf = (p: MenuProduct): string => (p.partner_name ? `Tetangga: ${p.partner_name}` : p.category)
const cats = computed(() => ['Semua', ...new Set(props.products.map(catOf)), ...(props.extra ? [props.extra] : [])])
const shown = computed(() => props.products.filter(p => (cat.value === 'Semua' || catOf(p) === cat.value) && (!q.value || p.name.toLowerCase().includes(q.value.toLowerCase()))))
const soldOut = (p: MenuProduct): boolean => p.sold_out || (p.stock !== null && p.stock <= 0)
</script>

<template>
  <div class="min-w-0">
    <label class="relative mb-3 block">
      <UIcon
        name="i-lucide-search"
        class="absolute left-3 top-3.5 size-4 shrink-0 text-ink/50"
      />
      <input
        v-model="q"
        aria-label="Cari menu"
        class="field w-full !pl-9"
        placeholder="Cari menu"
      >
    </label>
    <div
      class="no-bar mb-3 flex gap-1 overflow-x-auto pb-1"
      role="tablist"
    >
      <button
        v-for="c in cats"
        :key="c"
        type="button"
        role="tab"
        :aria-selected="cat === c"
        class="whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold"
        :class="cat === c ? 'bg-felt text-tile' : 'bg-white'"
        @click="cat = c"
      >
        {{ c }}
      </button>
    </div>

    <slot
      v-if="extra && cat === extra"
      name="extra"
    />
    <div
      v-else
      class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4"
    >
      <button
        v-for="p in shown"
        :key="p.id"
        type="button"
        :disabled="soldOut(p)"
        class="tile-flat flex items-center gap-2.5 p-2.5 text-left sm:gap-3 sm:p-3 active:translate-y-0.5 disabled:opacity-50"
        @click="emit('pick', p)"
      >
        <ProductArt
          :p="p"
          :size="44"
        />
        <span class="min-w-0">
          <b class="block text-sm leading-tight">{{ p.name }}</b>
          <span class="num text-sm">{{ rupiah(p.price) }}</span>
          <span
            v-if="soldOut(p)"
            class="block text-xs font-bold text-red-dot"
          >Habis</span>
          <span
            v-else-if="p.stock !== null"
            class="block text-xs"
            :class="p.stock <= p.low_stock ? 'font-bold text-red-dot' : 'text-ink/60'"
          >Stok {{ p.stock }}</span>
          <span
            v-else-if="p.options.length"
            class="block text-xs text-ink/60"
          >Ada pilihan</span>
        </span>
      </button>
      <p
        v-if="!shown.length"
        class="col-span-full py-4 text-center text-sm text-ink/60"
      >
        Menu tidak ditemukan.
      </p>
    </div>
  </div>
</template>
