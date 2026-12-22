<script setup lang="ts">
import { LESSONS, LEVELS, lessonText } from '~/data/lessons'

/** Daftar pelajaran. Terbuka untuk semua orang; tanda sudah dibaca disimpan di HP. */
definePageMeta({ layout: 'player' })
useHead({ title: 'Belajar mahjong' })

const { read, done } = useLessons()
const q = ref('')
const found = computed(() => {
  const words = q.value.toLowerCase().split(/\s+/).filter(Boolean)
  return new Set(LESSONS.filter(l => words.every(w => lessonText(l).includes(w))).map(l => l.slug))
})
const levels = computed(() => LEVELS.map(l => ({ ...l, lessons: l.lessons.filter(x => found.value.has(x.slug)) })).filter(l => l.lessons.length))
const count = computed(() => LESSONS.filter(l => read.value.includes(l.slug)).length)
const next = computed(() => LESSONS.find(l => !done(l.slug)))
const no = (slug: string): number => LESSONS.findIndex(l => l.slug === slug) + 1
</script>

<template>
  <div class="pt-5">
    <h1 class="mt-4 font-display text-4xl font-extrabold">
      Belajar mahjong
    </h1>
    <p class="mt-1 text-tile/80">
      {{ LESSONS.length }} pelajaran singkat, dari mengenal ubin sampai siap ikut turnamen.
    </p>

    <section class="mt-4 rounded-3xl bg-tema p-5 text-white">
      <p class="text-sm">
        {{ count }} dari {{ LESSONS.length }} sudah dibaca
      </p>
      <div
        class="mt-2 h-2 overflow-hidden rounded-full bg-white/25"
        aria-hidden="true"
      >
        <div
          class="h-full rounded-full bg-white"
          :style="{ width: `${(count / LESSONS.length) * 100}%` }"
        />
      </div>
      <NuxtLink
        v-if="next"
        :to="`/belajar/${next.slug}`"
        class="mt-4 flex min-h-12 items-center justify-between gap-3 rounded-xl bg-white px-4 py-2 font-bold text-[var(--tema-deep)]"
      >
        {{ count ? 'Lanjut' : 'Mulai' }}: {{ next.title }}
        <UIcon
          name="i-lucide-arrow-right"
          class="size-5 shrink-0"
        />
      </NuxtLink>
      <p
        v-else
        class="mt-3 font-bold"
      >
        Semua pelajaran selesai. Sampai ketemu di meja!
      </p>
    </section>

    <SearchBox
      v-model="q"
      class="mt-4"
      label="Cari pelajaran"
      placeholder="Cari, misalnya kong atau dealer"
    />

    <section
      v-for="l in levels"
      :key="l.no"
      class="mt-7"
    >
      <h2 class="font-display text-2xl font-extrabold">
        {{ l.title }}
      </h2>
      <p class="text-sm text-tile/80">
        {{ l.text }}
      </p>
      <ul class="panel mt-3 divide-y divide-[var(--tema-line)]">
        <li
          v-for="x in l.lessons"
          :key="x.slug"
        >
          <NuxtLink
            :to="`/belajar/${x.slug}`"
            class="flex min-h-18 items-center gap-3 p-4"
          >
            <span
              class="grid size-11 shrink-0 place-items-center rounded-full font-display text-lg font-extrabold"
              :class="done(x.slug) ? 'bg-[var(--tema)] text-white' : 'bg-[var(--tema-soft)] text-[var(--tema)]'"
            >
              <UIcon
                v-if="done(x.slug)"
                name="i-lucide-check"
                class="size-5"
              />
              <template v-else>{{ no(x.slug) }}</template>
            </span>
            <span class="min-w-0 flex-1">
              <b class="block">{{ x.title }}<span
                v-if="done(x.slug)"
                class="sr-only"
              > (sudah dibaca)</span></b>
              <span class="block text-sm text-tile/75">{{ x.sub }}</span>
            </span>
            <span class="shrink-0 text-xs text-tile/75">{{ x.min }} menit</span>
          </NuxtLink>
        </li>
      </ul>
    </section>
    <p
      v-if="!levels.length"
      class="panel mt-6 p-5 text-center"
    >
      Tidak ada pelajaran tentang "{{ q }}". Coba kata lain.
    </p>

    <NuxtLink
      to="/kamus-ubin"
      class="panel mt-7 flex min-h-18 items-center gap-4 p-4"
    >
      <TileRow
        :tiles="['m5', 's1', 'dr']"
        :size="44"
      />
      <span class="flex-1"><b class="block">Kamus Ubin</b><span class="text-sm text-tile/75">Arti dan cara membaca tiap ubin</span></span>
      <UIcon
        name="i-lucide-chevron-right"
        class="size-5 text-tile/50"
      />
    </NuxtLink>
  </div>
</template>
