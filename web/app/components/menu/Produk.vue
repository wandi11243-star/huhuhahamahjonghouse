<script setup lang="ts">
import { rupiah } from '~/utils/format'

/** Satu produk di Menu & stok. Nama, harga, stok, dan semua tombolnya selalu terlihat, juga di HP. */
export interface MenuRow {
  id?: number
  name: string
  category: string
  price: number
  cost: number
  stock: number
  low_stock: number
  sold_out: boolean | number
  station: string
  icon: string
  photo?: string | null
  partner_id: number | string | null
  partner_name?: string | null
  options: { name: string }[]
}
const props = defineProps<{ p: MenuRow, canEdit: boolean, busy: boolean }>()
defineEmits<{ price: [], soldout: [], buy: [], adjust: [], edit: [] }>()
const own = computed(() => !props.p.partner_id)
const isLow = computed(() => own.value && props.p.stock <= props.p.low_stock)
const margin = computed(() => (props.p.price ? Math.round((props.p.price - props.p.cost) / props.p.price * 100) : 0))
</script>

<template>
  <li
    class="flex flex-col gap-3 rounded-2xl bg-white p-4"
    :aria-label="p.name"
  >
    <div class="flex items-start gap-3">
      <ProductArt
        :p="p"
        :size="44"
      />
      <div class="min-w-0 flex-1">
        <p class="break-words font-bold leading-tight">
          {{ p.name }}
        </p>
        <p class="mt-0.5 text-sm text-ink/70">
          {{ own ? `${p.category}, ${p.station === 'dapur' ? 'dapur' : 'bar'}` : p.partner_name }}<template v-if="p.options?.length">
            · {{ p.options.map(o => o.name).join(', ') }}
          </template>
        </p>
      </div>
      <KitPill
        v-if="p.sold_out"
        tone="red"
      >
        Habis
      </KitPill>
    </div>
    <div class="flex items-center justify-between gap-2">
      <b class="num text-xl">{{ rupiah(p.price) }}</b>
      <button
        v-if="canEdit"
        type="button"
        class="btn btn-sm btn-gold"
        :aria-label="`Ganti harga ${p.name}`"
        @click="$emit('price')"
      >
        <UIcon
          name="i-lucide-pencil"
          class="size-4 shrink-0"
        /> Ganti harga
      </button>
    </div>
    <dl
      v-if="own"
      class="grid grid-cols-3 gap-2 text-sm"
    >
      <div class="rounded-xl bg-pos px-3 py-2">
        <dt class="text-xs text-ink/70">
          Stok
        </dt>
        <dd
          class="num font-bold"
          :class="isLow ? 'text-red-dot' : ''"
        >
          {{ p.stock }}
        </dd>
      </div>
      <div class="rounded-xl bg-pos px-3 py-2">
        <dt class="text-xs text-ink/70">
          HPP
        </dt>
        <dd class="num font-bold">
          {{ rupiah(p.cost) }}
        </dd>
      </div>
      <div class="rounded-xl bg-pos px-3 py-2">
        <dt class="text-xs text-ink/70">
          Margin
        </dt>
        <dd class="num font-bold">
          {{ margin }}%
        </dd>
      </div>
    </dl>
    <div class="mt-auto grid grid-cols-2 gap-2">
      <template v-if="own">
        <button
          type="button"
          class="btn btn-sm btn-line"
          @click="$emit('buy')"
        >
          Belanja
        </button>
        <button
          type="button"
          class="btn btn-sm btn-line"
          @click="$emit('adjust')"
        >
          Koreksi stok
        </button>
      </template>
      <button
        type="button"
        class="btn btn-sm btn-line"
        :class="canEdit ? '' : 'col-span-2'"
        :disabled="busy"
        @click="$emit('soldout')"
      >
        {{ p.sold_out ? 'Ada lagi' : 'Tandai habis' }}
      </button>
      <button
        v-if="canEdit"
        type="button"
        class="btn btn-sm btn-line"
        @click="$emit('edit')"
      >
        Ubah
      </button>
    </div>
  </li>
</template>
