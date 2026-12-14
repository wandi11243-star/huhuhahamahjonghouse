<script setup lang="ts">
/** Kotak putih berjudul. `tone` memberi kepala berwarna supaya bagian penting langsung kelihatan. */
const props = defineProps<{ title?: string, icon?: string, tone?: 'green' | 'red' | 'gold' | 'blue' }>()
const HEAD = { green: 'bg-felt text-tile', red: 'bg-cinnabar text-white', gold: 'bg-gold text-ink', blue: 'bg-blue-dot text-white' }
const head = computed(() => (props.tone ? `${HEAD[props.tone]} -mx-4 -mt-4 mb-3 rounded-t-2xl px-4 py-3` : 'mb-2'))
</script>

<template>
  <section class="bg-white rounded-2xl p-4">
    <div
      v-if="title || $slots.right"
      class="flex min-h-8 flex-wrap items-center justify-between gap-2"
      :class="head"
    >
      <h2
        class="flex items-center gap-2 font-bold"
        :class="tone ? 'text-xl' : 'text-lg'"
      >
        <UIcon
          v-if="icon"
          :name="icon"
          class="size-5 shrink-0"
        />
        {{ title }}
      </h2>
      <slot name="right" />
    </div>
    <slot />
  </section>
</template>
