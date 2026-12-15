<script setup lang="ts">
/**
 * Kerangka abu-abu yang berkedip selama data pertama dimuat, supaya halaman tidak kosong atau menampilkan angka 0 dulu.
 * page = judul, kotak besar, dan kartu angka; cards = kartu angka; rows = daftar baris.
 */
withDefaults(defineProps<{ kind?: 'page' | 'cards' | 'rows', count?: number, label?: string }>(), { kind: 'rows', count: 5, label: 'Memuat data' })
</script>

<template>
  <div
    role="status"
    aria-busy="true"
    :aria-label="label"
    class="animate-pulse"
  >
    <div
      v-if="kind === 'page'"
      class="space-y-4"
    >
      <div class="h-10 w-64 max-w-full rounded-xl bg-ink/8" />
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          v-for="i in 4"
          :key="i"
          class="h-28 rounded-2xl bg-white p-4"
        >
          <div class="h-3 w-20 rounded bg-ink/10" />
          <div class="mt-3 h-8 w-28 max-w-full rounded-lg bg-ink/10" />
        </div>
      </div>
      <div class="rounded-2xl bg-white p-4 space-y-3">
        <div
          v-for="i in count"
          :key="i"
          class="flex items-center justify-between gap-4"
        >
          <div
            class="h-4 rounded bg-ink/10"
            :class="i % 2 ? 'w-1/3' : 'w-1/2'"
          />
          <div class="h-4 w-20 rounded bg-ink/10" />
        </div>
      </div>
    </div>
    <div
      v-else-if="kind === 'cards'"
      class="grid grid-cols-2 lg:grid-cols-4 gap-3"
    >
      <div
        v-for="i in count"
        :key="i"
        class="h-28 rounded-2xl bg-white p-4"
      >
        <div class="h-3 w-20 rounded bg-ink/10" />
        <div class="mt-3 h-8 w-28 max-w-full rounded-lg bg-ink/10" />
        <div class="mt-2 h-3 w-24 rounded bg-ink/10" />
      </div>
    </div>
    <div
      v-else
      class="rounded-2xl bg-white p-4 space-y-3"
    >
      <div
        v-for="i in count"
        :key="i"
        class="flex items-center justify-between gap-4"
      >
        <div
          class="h-4 rounded bg-ink/10"
          :class="i % 3 === 0 ? 'w-1/4' : i % 2 ? 'w-1/3' : 'w-1/2'"
        />
        <div class="h-4 w-20 rounded bg-ink/10" />
      </div>
    </div>
  </div>
</template>
