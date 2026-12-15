<script setup lang="ts">
import { DRAGONS, FLOWERS, SUITS, WINDS, sortTiles } from '~/utils/mahjong'

const tiles = defineModel<string[]>({ required: true })

const TABS: [string, string, readonly string[]][] = [
  ['angka', 'Angka', SUITS.flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => s + n))],
  ['honor', 'Angin dan naga', [...WINDS, ...DRAGONS]],
  ['bunga', 'Bunga', FLOWERS],
  ['joker', 'Joker', ['jk']],
]
const SUIT_NAME: Record<string, string> = { m: 'Karakter 萬', p: 'Bulat 筒', s: 'Bambu 條' }
const tab = ref('angka')

const counts = computed(() => tiles.value.reduce<Record<string, number>>((a, t) => ({ ...a, [t]: (a[t] ?? 0) + 1 }), {}))
const body = computed(() => tiles.value.filter(t => !(FLOWERS as readonly string[]).includes(t)))
const max = (t: string): number => ((FLOWERS as readonly string[]).includes(t) ? 1 : 4)
const list = computed(() => TABS.find(x => x[0] === tab.value)?.[2] ?? [])

function add(t: string): void {
  if ((counts.value[t] ?? 0) < max(t) && body.value.length < 18) {
    tiles.value = sortTiles([...tiles.value, t])
  }
}
function remove(i: number): void {
  tiles.value = tiles.value.filter((_, j) => j !== i)
}
</script>

<template>
  <div>
    <div class="mb-2 flex items-center justify-between">
      <p class="text-sm font-semibold">
        <span class="num">{{ body.length }}</span> dari 14 ubin<template v-if="body.length > 14">
          , {{ body.length - 14 }} kuartet
        </template>
      </p>
      <button
        v-if="tiles.length"
        class="btn btn-xs btn-line"
        @click="tiles = []"
      >
        Kosongkan
      </button>
    </div>
    <div class="flex min-h-16 flex-wrap items-end gap-1 rounded-2xl bg-pos p-2">
      <MTile
        v-for="(t, i) in tiles"
        :key="i"
        :t="t"
        :size="40"
        :label="`Hapus ${t}`"
        @click="remove(i)"
      />
      <p
        v-if="!tiles.length"
        class="p-2 text-sm text-ink/60"
      >
        Ketuk ubin di bawah untuk menambah. Ketuk ubin di sini untuk menghapus.
      </p>
    </div>
    <div
      class="mt-3 flex gap-1 overflow-x-auto"
      role="tablist"
    >
      <button
        v-for="[k, l] in TABS"
        :key="k"
        role="tab"
        :aria-selected="tab === k"
        class="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold"
        :class="tab === k ? 'bg-ink text-tile' : 'bg-pos'"
        @click="tab = k"
      >
        {{ l }}
      </button>
    </div>
    <template v-if="tab === 'angka'">
      <div
        v-for="s in SUITS"
        :key="s"
        class="mt-3"
      >
        <p class="mb-1 text-xs font-semibold text-ink/60">
          {{ SUIT_NAME[s] }}
        </p>
        <div class="grid grid-cols-9 justify-items-center gap-1">
          <MTile
            v-for="n in 9"
            :key="n"
            :t="s + n"
            :size="42"
            :badge="counts[s + n]"
            :dim="(counts[s + n] ?? 0) >= 4"
            @click="add(s + n)"
          />
        </div>
      </div>
    </template>
    <div
      v-else
      class="mt-3 flex flex-wrap gap-2"
    >
      <MTile
        v-for="t in list"
        :key="t"
        :t="t"
        :size="52"
        :badge="counts[t]"
        :dim="(counts[t] ?? 0) >= max(t)"
        @click="add(t)"
      />
    </div>
  </div>
</template>
