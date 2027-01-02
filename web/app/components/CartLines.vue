<script setup lang="ts">
import type { CartLine } from '~/utils/cart'
import { optionText, stepCart } from '~/utils/cart'
import { rupiah } from '~/utils/format'

/** Isi keranjang dengan tombol tambah dan kurang. */
const props = withDefaults(defineProps<{ max?: number, disabled?: boolean }>(), { max: 99, disabled: false })
const cart = defineModel<CartLine[]>({ required: true })
const step = (x: CartLine, d: number): void => {
  cart.value = stepCart(cart.value, x.key, d, props.max)
}
</script>

<template>
  <ul class="divide-y divide-pos">
    <li
      v-for="x in cart"
      :key="x.key"
      class="flex items-center gap-2 py-2"
    >
      <span class="min-w-0 flex-1 text-sm">
        <b class="block leading-tight">{{ x.name }}</b>
        <span
          v-if="optionText(x.options) || x.note"
          class="block text-xs text-ink/70"
        >{{ [optionText(x.options), x.note].filter(Boolean).join(', ') }}</span>
        <span class="num text-xs">{{ rupiah(x.price * x.qty) }}</span>
      </span>
      <button
        type="button"
        class="btn btn-soft size-10 shrink-0 !p-0"
        :aria-label="x.qty > 1 ? `Kurangi ${x.name}` : `Hapus ${x.name}`"
        :disabled="disabled"
        @click="step(x, -1)"
      >
        <UIcon
          :name="x.qty > 1 ? 'i-lucide-minus' : 'i-lucide-trash-2'"
          class="size-4 shrink-0"
        />
      </button>
      <b class="num w-6 shrink-0 text-center">{{ x.qty }}</b>
      <button
        type="button"
        class="btn btn-soft size-10 shrink-0 !p-0"
        :aria-label="`Tambah jumlah ${x.name}`"
        :disabled="disabled || x.qty >= max"
        @click="step(x, 1)"
      >
        <UIcon
          name="i-lucide-plus"
          class="size-4 shrink-0"
        />
      </button>
    </li>
  </ul>
</template>
