<script setup lang="ts">
import { DRAGONS, FLOWERS, SUITS, WINDS, sortTiles } from '~/utils/mahjong'

const tiles = defineModel<string[]>({ required: true })
/**
 * Jarak dari atas layar tempat ubin pilihan berhenti saat digulir. Ubin pilihan dan tab tetap terlihat
 * sementara daftar ubin di bawahnya digulir. pad = jarak pinggir wadahnya, supaya latarnya menutup penuh.
 */
const props = withDefaults(defineProps<{ stickyTop?: string, pad?: string }>(), { stickyTop: '0px', pad: '1.25rem' })

const TABS: [string, string, readonly string[]][] = [
  ['angka', 'Angka', SUITS.flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => s + n))],
  ['honor', 'Angin & naga', [...WINDS, ...DRAGONS]],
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
    <div
      class="sticky z-10 bg-white pt-2 pb-3 shadow-[0_8px_10px_-8px_rgb(0_0_0/.25)]"
      :style="{ top: props.stickyTop, marginInline: `calc(${props.pad} * -1)`, paddingInline: props.pad }"
    >
      <div class="mb-2 flex items-center justify-between gap-2">
        <p class="flex flex-wrap items-center gap-2 font-bold">
          <span><span class="num">{{ body.length }}</span> dari 14 ubin<template v-if="body.length > 14">
            , {{ body.length - 14 }} kuartet
          </template></span>
          <span
            v-if="body.length < 14"
            class="rounded-full bg-[var(--tema-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--tema-ink)]"
          >kurang {{ 14 - body.length }}</span>
        </p>
        <button
          v-if="tiles.length"
          class="btn btn-xs btn-line"
          @click="tiles = []"
        >
          Kosongkan
        </button>
      </div>
      <div class="flex max-h-[30vh] flex-wrap items-end gap-1 overflow-y-auto">
        <MTile
          v-for="(t, i) in tiles"
          :key="i"
          :t="t"
          :size="42"
          :label="`Hapus ${t}`"
          @click="remove(i)"
        />
        <span
          v-for="i in Math.max(0, 14 - body.length)"
          :key="`slot${i}`"
          class="h-[42px] w-[31px] rounded-md border-2 border-dashed border-[var(--tema-line)]"
          aria-hidden="true"
        />
      </div>
      <p class="mt-1 text-xs text-ink/60">
        Ketuk ubin di bawah untuk menambah. Ketuk ubin di atas untuk menghapus.
      </p>
      <div
        class="no-bar mt-2 flex gap-1 overflow-x-auto rounded-full bg-[var(--tema-soft)] p-1"
        role="tablist"
      >
        <button
          v-for="[k, l] in TABS"
          :key="k"
          role="tab"
          :aria-selected="tab === k"
          class="min-h-10 flex-auto whitespace-nowrap rounded-full px-2.5 text-sm font-bold"
          :class="tab === k ? 'bg-[var(--tema)] text-white shadow' : 'text-[var(--tema-ink)]'"
          @click="tab = k"
        >
          {{ l }}
        </button>
      </div>
    </div>
    <template v-if="tab === 'angka'">
      <div
        v-for="s in SUITS"
        :key="s"
        class="mt-4"
      >
        <p class="mb-2 text-xs font-bold tracking-wider text-ink/60 uppercase">
          {{ SUIT_NAME[s] }}
        </p>
        <div class="grid grid-cols-5 justify-items-center gap-x-2 gap-y-3">
          <MTile
            v-for="n in 9"
            :key="n"
            :t="s + n"
            :size="72"
            :badge="counts[s + n]"
            :dim="(counts[s + n] ?? 0) >= 4"
            @click="add(s + n)"
          />
        </div>
      </div>
    </template>
    <div
      v-else
      class="mt-4 grid grid-cols-4 justify-items-center gap-x-2 gap-y-3"
    >
      <MTile
        v-for="t in list"
        :key="t"
        :t="t"
        :size="72"
        :badge="counts[t]"
        :dim="(counts[t] ?? 0) >= max(t)"
        @click="add(t)"
      />
    </div>
  </div>
</template>
