<script setup lang="ts">
/** Pintasan ke halaman yang tidak punya tab sendiri di HP. */
const LINKS = [
  { to: '/acara', title: 'Acara dan turnamen', text: 'Jadwal main bareng di venue', icon: 'i-lucide-calendar-days' },
  { to: '/aturan', title: 'Aturan main dan skor', text: 'Baru belajar? Mulai dari sini', icon: 'i-lucide-book-open' },
  { to: '/hitung', title: 'Kalkulator faan', text: 'Pilih ubin atau combo, lihat poinnya', icon: 'i-lucide-calculator' },
]
</script>

<template>
  <ul class="divide-y divide-tile/15 rounded-2xl bg-felt-deep">
    <li
      v-for="l in LINKS"
      :key="l.to"
    >
      <NuxtLink
        :to="l.to"
        class="flex min-h-16 items-center gap-3 p-4"
      >
        <UIcon
          :name="l.icon"
          class="size-6 shrink-0 text-gold"
        />
        <span class="flex-1 min-w-0">
          <b class="block">{{ l.title }}</b>
          <span class="block text-xs text-tile/70">{{ l.text }}</span>
        </span>
        <span aria-hidden="true">›</span>
      </NuxtLink>
    </li>
  </ul>
</template>
