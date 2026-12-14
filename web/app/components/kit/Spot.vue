<script setup lang="ts">
/** Angka utama dengan latar warna penuh. Hijau = uang masuk atau untung, merah = keluar atau rugi, emas = perlu diperhatikan. */
withDefaults(defineProps<{ label: string, value: string | number, sub?: string, icon?: string, tone?: 'green' | 'red' | 'gold' | 'blue' | 'plain', big?: boolean }>(), { tone: 'plain' })
const BG = { green: 'bg-felt text-tile', red: 'bg-cinnabar text-white', gold: 'bg-gold text-ink', blue: 'bg-blue-dot text-white', plain: 'bg-white text-ink' }
</script>

<template>
  <div
    class="min-w-0 rounded-2xl p-4"
    :class="BG[tone]"
  >
    <p class="flex items-center gap-2 text-sm font-semibold">
      <UIcon
        v-if="icon"
        :name="icon"
        class="size-5 shrink-0"
      />
      {{ label }}
    </p>
    <p
      class="font-display font-extrabold num leading-tight mt-1 break-words"
      :class="big ? 'text-4xl md:text-5xl' : 'text-2xl md:text-3xl'"
    >
      {{ value }}
    </p>
    <p
      v-if="sub"
      class="text-sm mt-1"
    >
      {{ sub }}
    </p>
    <slot />
  </div>
</template>
