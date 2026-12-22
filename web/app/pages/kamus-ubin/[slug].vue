<script setup lang="ts">
import { GROUPS, TILES, tileByCode, tileBySlug } from '~/data/tiles'
import { COMBO_INFO, HK_COMBO_INFO } from '~/utils/combo-info'
import { handExamples } from '~/utils/hand-examples'
import { combosFor, ruleDef } from '~/utils/mahjong'

definePageMeta({ layout: 'player' })

const route = useRoute()
const tile = computed(() => tileBySlug(String(route.params.slug)))
const at = computed(() => (tile.value ? TILES.indexOf(tile.value) : -1))
const prev = computed(() => TILES[at.value - 1])
const next = computed(() => (at.value >= 0 ? TILES[at.value + 1] : undefined))
const group = computed(() => GROUPS.find(g => g.key === tile.value?.group))
const facts = computed(() => tile.value
  ? [['Nama Inggris', tile.value.en], ['Huruf', tile.value.han], ['Dibaca', tile.value.read], ['Kelompok', group.value?.title ?? ''], ['Jumlah per set', `${tile.value.copies} ubin`]]
  : [])
/** Nilai diambil dari mesin hitung, keterangan dari panduan aturan. */
const hands = computed(() => {
  const t = tile.value
  if (!t) {
    return []
  }
  const values = combosFor(t.rule)
  return t.hands.flatMap((id) => {
    const c = values[id]
    return c ? [{ id, name: c.name, v: c.v, desc: [...COMBO_INFO, ...HK_COMBO_INFO].find(i => i.id === id)?.desc ?? '', ex: handExamples[id] }] : []
  })
})
const all = ref(false)
watch(tile, () => {
  all.value = false
})
const shown = computed(() => (all.value ? hands.value : hands.value.slice(0, 4)))
const unit = computed(() => (tile.value?.rule === 'hk18' ? 'faan' : 'poin'))
useHead({ title: () => (tile.value ? `${tile.value.name}, Kamus Ubin` : 'Kamus Ubin') })
</script>

<template>
  <div class="pt-5">
    <NuxtLink
      to="/kamus-ubin"
      class="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--tema)]"
    >
      <UIcon
        name="i-lucide-arrow-left"
        class="size-4"
      /> Semua ubin
    </NuxtLink>

    <p
      v-if="!tile"
      class="panel mt-4 p-5"
    >
      Ubin ini tidak ada di kamus.
    </p>

    <article v-else>
      <div class="mt-2 flex flex-col items-center gap-5 rounded-3xl bg-[var(--tema-soft)] p-6 sm:flex-row sm:items-start">
        <MTile
          :t="tile.t"
          :size="190"
        />
        <div class="w-full min-w-0 flex-1">
          <h1 class="text-center font-display text-4xl font-extrabold sm:text-left">
            {{ tile.name }}
          </h1>
          <dl class="mt-3 divide-y divide-[var(--tema-line)] text-sm">
            <div
              v-for="[k, v] in facts"
              :key="k"
              class="flex justify-between gap-3 py-2"
            >
              <dt class="text-tile/80">
                {{ k }}
              </dt>
              <dd class="text-right text-base font-bold">
                {{ v }}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <section class="mt-6">
        <h2 class="font-display text-2xl font-extrabold">
          Cara mengenalinya
        </h2>
        <p class="mt-2">
          {{ tile.look }}
        </p>
      </section>

      <section
        v-if="tile.alike.length"
        class="mt-6"
      >
        <h2 class="font-display text-2xl font-extrabold">
          Jangan tertukar dengan
        </h2>
        <ul class="mt-3 space-y-2">
          <li
            v-for="a in tile.alike"
            :key="a.t"
          >
            <NuxtLink
              :to="`/kamus-ubin/${tileByCode(a.t)?.slug}`"
              class="panel flex items-center gap-4 p-4"
            >
              <TileRow
                :tiles="[tile.t, a.t]"
                :size="50"
              />
              <span class="flex-1"><b class="block">{{ tileByCode(a.t)?.name }}</b><span class="text-sm">{{ a.why }}</span></span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-2xl font-extrabold">
          Perannya dalam permainan
        </h2>
        <p class="mt-2">
          {{ tile.role }}
        </p>
        <LessonBlock
          class="mt-3"
          :b="{ tip: tile.tip }"
        />
      </section>

      <section class="mt-6">
        <h2 class="font-display text-2xl font-extrabold">
          Contoh susunan
        </h2>
        <ul class="mt-3 grid grid-cols-2 gap-2">
          <li
            v-for="(s, i) in tile.sets"
            :key="i"
            class="panel p-3"
          >
            <TileRow
              :tiles="s.tiles"
              :size="42"
            />
            <span class="mt-2 block text-sm font-semibold">{{ s.name }}</span>
          </li>
        </ul>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-2xl font-extrabold">
          Hand yang memakainya
        </h2>
        <p class="text-sm text-tile/80">
          Nilai menurut {{ ruleDef(tile.rule).name }}.
        </p>
        <ul class="panel mt-3 divide-y divide-[var(--tema-line)]">
          <li
            v-for="c in shown"
            :key="c.id"
            class="p-4"
          >
            <div class="flex items-baseline justify-between gap-3">
              <b>{{ c.name }}</b>
              <span class="shrink-0 font-bold tabular-nums text-[var(--tema)]">{{ c.v }} {{ unit }}</span>
            </div>
            <p class="mt-1 text-sm">
              {{ c.desc }}
            </p>
            <TileRow
              v-if="c.ex"
              class="mt-2"
              :groups="c.ex"
              :size="30"
            />
          </li>
        </ul>
        <button
          v-if="hands.length > shown.length"
          type="button"
          class="btn btn-soft mt-3 min-h-12 w-full"
          @click="all = true"
        >
          Tampilkan {{ hands.length - shown.length }} hand lagi
        </button>
      </section>

      <nav
        class="mt-7 grid grid-cols-2 gap-3"
        aria-label="Ubin lain"
      >
        <NuxtLink
          v-if="prev"
          :to="`/kamus-ubin/${prev.slug}`"
          class="panel flex items-center gap-3 p-3"
        >
          <MTile
            :t="prev.t"
            :size="44"
            label=""
          /><b class="text-sm">{{ prev.name }}</b>
        </NuxtLink>
        <NuxtLink
          v-if="next"
          :to="`/kamus-ubin/${next.slug}`"
          class="panel col-start-2 flex items-center justify-end gap-3 p-3 text-right"
        >
          <b class="text-sm">{{ next.name }}</b><MTile
            :t="next.t"
            :size="44"
            label=""
          />
        </NuxtLink>
      </nav>
    </article>
  </div>
</template>
