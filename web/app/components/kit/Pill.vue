<script setup lang="ts">
/** Label bulat kecil, sama dengan Pill versi lama. */
const props = withDefaults(defineProps<{ tone?: 'soft' | 'felt' | 'gold' | 'red' | 'green' | 'white' | 'blue' }>(), { tone: 'soft' })
const TONE = { soft: 'bg-pos text-ink', felt: 'bg-felt text-tile', gold: 'bg-gold text-ink', red: 'bg-red-dot text-white', green: 'bg-bamboo text-white', white: 'bg-white text-ink', blue: 'bg-blue-dot text-white' }
const cls = computed(() => TONE[props.tone])
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap"
    :class="cls"
  ><slot /></span>
</template>
