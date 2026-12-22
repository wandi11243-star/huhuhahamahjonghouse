<script setup lang="ts">
/** Pintasan ke halaman yang tidak punya tab sendiri di HP. */
const LINKS = [
  { to: '/belajar', title: 'Belajar mahjong', text: 'Dari nol sampai siap ikut turnamen', icon: 'i-lucide-graduation-cap' },
  { to: '/kamus-ubin', title: 'Kamus Ubin', text: 'Arti dan cara membaca tiap ubin', icon: 'i-lucide-book-a' },
  { to: '/acara', title: 'Acara dan turnamen', text: 'Jadwal main bareng di venue', icon: 'i-lucide-calendar-days' },
  { to: '/hitung', title: 'Kalkulator dan aturan main', text: 'Hitung poin, baca aturan dan contoh ubinnya', icon: 'i-lucide-calculator' },
]
</script>

<template>
  <ul class="divide-y divide-[var(--tema-line)] panel">
    <li
      v-for="l in LINKS"
      :key="l.to"
    >
      <NuxtLink
        :to="l.to"
        class="flex min-h-18 items-center gap-3 p-4"
      >
        <span class="ikon-tema"><UIcon
          :name="l.icon"
          class="size-5"
        /></span>
        <span class="flex-1 min-w-0">
          <b class="block">{{ l.title }}</b>
          <span class="block text-xs text-tile/70">{{ l.text }}</span>
        </span>
        <UIcon
          name="i-lucide-chevron-right"
          class="size-5 shrink-0 text-tile/50"
        />
      </NuxtLink>
    </li>
  </ul>
</template>
