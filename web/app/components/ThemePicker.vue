<script setup lang="ts">
import { TEMA } from '~/composables/useTema'

/** Pilihan warna tema halaman pemain. Tersimpan di HP ini. */
const { tema, set } = useTema()
</script>

<template>
  <section
    class="panel p-4"
    aria-labelledby="tema-judul"
  >
    <div class="flex items-center gap-3">
      <span class="ikon-tema"><UIcon
        name="i-lucide-palette"
        class="size-5"
      /></span>
      <div class="min-w-0">
        <h2
          id="tema-judul"
          class="font-bold"
        >
          Warna aplikasi
        </h2>
        <p class="text-sm text-tile/70">
          Latar tetap putih. Tersimpan di HP ini.
        </p>
      </div>
    </div>
    <div
      class="mt-3 grid grid-cols-3 gap-2"
      role="radiogroup"
      aria-label="Warna aplikasi"
    >
      <button
        v-for="t in TEMA"
        :key="t.key"
        type="button"
        role="radio"
        :aria-checked="tema === t.key"
        class="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-2 text-sm font-bold"
        :class="tema === t.key ? 'border-[var(--tema)] bg-[var(--tema-soft)]' : 'border-[var(--tema-line)] bg-white'"
        @click="set(t.key)"
      >
        <span
          class="size-5 shrink-0 rounded-full"
          :style="{ background: t.color }"
          aria-hidden="true"
        />
        {{ t.label }}
      </button>
    </div>
  </section>
</template>
