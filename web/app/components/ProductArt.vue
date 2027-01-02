<script setup lang="ts">
const props = withDefaults(defineProps<{ p: { category: string, photo?: string | null, partner_id?: number | string | null, icon?: string | null }, size?: number }>(), { size: 88 })

const TONE: Record<string, string> = { Hangat: 'bg-[#7A3E1D]', Dingin: 'bg-blue-dot', Camilan: 'bg-[#9A6B12]' }
const ICON: Record<string, string> = {
  kopi: 'i-lucide-coffee',
  teh: 'i-lucide-leaf',
  jahe: 'i-lucide-leaf',
  rempah: 'i-lucide-leaf',
  jamu: 'i-lucide-leaf',
  jeruk: 'i-lucide-citrus',
  air: 'i-lucide-glass-water',
  camilan: 'i-lucide-cookie',
  bakso: 'i-lucide-soup',
  nasi: 'i-lucide-utensils-crossed',
  kebab: 'i-lucide-utensils-crossed',
  sate: 'i-lucide-utensils-crossed',
}
const icon = computed(() => ICON[props.p.icon ?? ''] ?? (props.p.partner_id ? 'i-lucide-utensils-crossed' : 'i-lucide-cup-soda'))
</script>

<template>
  <img
    v-if="p.photo"
    :src="p.photo"
    alt=""
    class="shrink-0 rounded-2xl object-cover"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
  <span
    v-else
    class="grid shrink-0 place-items-center rounded-2xl text-tile"
    :class="TONE[p.category] ?? 'bg-felt-light'"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  ><UIcon
    :name="icon"
    :style="{ width: `${size * 0.42}px`, height: `${size * 0.42}px` }"
  /></span>
</template>
