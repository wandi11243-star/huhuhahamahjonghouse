<script setup lang="ts">
import { GROUPS, searchTiles } from '~/data/tiles'
import type { TileGroup } from '~/data/tiles'

definePageMeta({ layout: 'player' })
useHead({ title: 'Kamus Ubin' })

const q = ref('')
const group = ref<TileGroup | ''>('')
const FILTER: [TileGroup | '', string][] = [['', 'Semua'], ...GROUPS.map(g => [g.key, g.short] as [TileGroup, string])]
const found = computed(() => searchTiles(q.value, group.value))
const groups = computed(() => GROUPS.map(g => ({ ...g, tiles: found.value.filter(t => t.group === g.key) })).filter(g => g.tiles.length))
</script>

<template>
  <div class="pt-5">
    <h1 class="mt-4 font-display text-4xl font-extrabold">
      Kamus Ubin
    </h1>
    <p class="mt-1 text-tile/80">
      Ketuk satu ubin untuk melihat arti, cara baca, dan kegunaannya.
    </p>
    <SearchBox
      v-model="q"
      class="mt-4"
      label="Cari ubin"
      placeholder="Cari, misalnya naga merah"
    />
    <div
      class="mt-3 flex flex-wrap gap-2"
      role="group"
      aria-label="Kelompok ubin"
    >
      <button
        v-for="[k, t] in FILTER"
        :key="k"
        type="button"
        class="min-h-11 rounded-full px-4 text-sm font-bold"
        :class="group === k ? 'bg-[var(--tema)] text-white' : 'bg-[var(--tema-soft)] text-tile'"
        :aria-pressed="group === k"
        @click="group = k"
      >
        {{ t }}
      </button>
    </div>

    <section
      v-for="g in groups"
      :key="g.key"
      class="mt-7"
    >
      <h2 class="font-display text-2xl font-extrabold">
        {{ g.title }}
      </h2>
      <p class="text-sm text-tile/80">
        {{ g.text }}
      </p>
      <ul class="mt-3 grid grid-cols-3 gap-2 min-[430px]:grid-cols-4 md:grid-cols-5">
        <li
          v-for="t in g.tiles"
          :key="t.t"
        >
          <NuxtLink
            :to="`/kamus-ubin/${t.slug}`"
            class="panel flex h-full flex-col items-center gap-2 px-1 py-3 text-center"
          >
            <MTile
              :t="t.t"
              :size="64"
              label=""
              aria-hidden="true"
            />
            <span class="text-sm font-semibold leading-tight">{{ t.name }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>
    <p
      v-if="!groups.length"
      class="panel mt-6 p-5 text-center"
    >
      Ubin "{{ q }}" tidak ditemukan. Coba nama lain, atau pilih Semua.
    </p>

    <NuxtLink
      to="/belajar/mengenal-ubin"
      class="btn btn-soft mt-7 flex min-h-12 w-full items-center justify-center gap-2"
    >
      Pelajaran: mengenal 144 ubin
    </NuxtLink>
  </div>
</template>
