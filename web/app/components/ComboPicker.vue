<script setup lang="ts">
import { COMBO_INFO, HK_COMBO_INFO, patternInfo } from '~/utils/combo-info'
import { handExamples } from '~/utils/hand-examples'
import { HK_SELF_DRAW, comboAllowed, combosFor, ruleDef } from '~/utils/mahjong'
import type { Picks, RuleDef } from '~/utils/mahjong'

const props = withDefaults(defineProps<{ selfDrawn: boolean | null, rule?: string | RuleDef, isDealer?: boolean }>(), { rule: 'orama108', isDealer: false })
const picks = defineModel<Picks>('picks', { required: true })
const jokers = defineModel<number>('jokers', { required: true })

const isHk = computed(() => ruleDef(props.rule).combos === 'hk')
// Nilai dan daftar ikut aturan (aturan buatan bisa mengubah nilai atau mematikan combo).
const catalog = computed(() => combosFor(props.rule))
const list = computed(() => [...(isHk.value ? HK_COMBO_INFO : COMBO_INFO), ...patternInfo(ruleDef(props.rule).patterns)]
  .filter(c => catalog.value[c.id])
  .map(c => ({ ...c, v: catalog.value[c.id]!.v, vj: catalog.value[c.id]!.vj ?? c.vj })))
const GROUPS = computed(() => [...new Set(list.value.map(c => c.group))])
const toggle = (id: number): void => {
  picks.value = { ...picks.value, [id]: picks.value[id] ? 0 : 1 }
}
const step = (id: number, d: number): void => {
  picks.value = { ...picks.value, [id]: Math.max(0, Math.min(8, (picks.value[id] ?? 0) + d)) }
}
function shown(id: number): boolean {
  if (!isHk.value) {
    return !(props.selfDrawn === false && [17, 19].includes(id))
  }
  const c = catalog.value[id]
  // Tarik sendiri HK ditambahkan otomatis, jadi tidak perlu dicentang.
  return !!c && id !== HK_SELF_DRAW && (props.selfDrawn === null || comboAllowed(c, props.selfDrawn, props.isDealer))
}
const visible = (g: string) => list.value.filter(c => c.group === g && shown(c.id))
</script>

<template>
  <div class="space-y-4">
    <div
      v-if="!isHk"
      class="flex items-center justify-between gap-3 rounded-2xl bg-pos p-3"
    >
      <span class="text-sm font-semibold">Joker di tangan menang</span>
      <span class="flex items-center gap-2">
        <button
          class="grid size-9 place-items-center rounded-full bg-white"
          aria-label="Kurangi joker"
          @click="jokers = Math.max(0, jokers - 1)"
        >
          <UIcon name="i-lucide-minus" />
        </button>
        <b class="num w-4 text-center">{{ jokers }}</b>
        <button
          class="grid size-9 place-items-center rounded-full bg-white"
          aria-label="Tambah joker"
          @click="jokers = Math.min(4, jokers + 1)"
        >
          <UIcon name="i-lucide-plus" />
        </button>
      </span>
    </div>
    <div
      v-for="g in GROUPS"
      :key="g"
    >
      <p class="mb-1 text-xs font-semibold text-ink/60">
        {{ g }}
      </p>
      <ul class="divide-y divide-pos rounded-2xl border-2 border-pos">
        <li
          v-for="c in visible(g)"
          :key="c.id"
          class="flex items-center gap-2 px-3 py-2"
        >
          <span
            v-if="c.per"
            class="flex items-center gap-1"
          >
            <button
              class="grid size-8 place-items-center rounded-full bg-pos"
              :aria-label="`Kurangi ${c.name}`"
              @click="step(c.id, -1)"
            ><UIcon name="i-lucide-minus" /></button>
            <b class="num w-4 text-center">{{ picks[c.id] ?? 0 }}</b>
            <button
              class="grid size-8 place-items-center rounded-full bg-pos"
              :aria-label="`Tambah ${c.name}`"
              @click="step(c.id, 1)"
            ><UIcon name="i-lucide-plus" /></button>
          </span>
          <input
            v-else
            type="checkbox"
            class="size-5 accent-[#138A3F]"
            :checked="!!picks[c.id]"
            :aria-label="c.name"
            @change="toggle(c.id)"
          >
          <span class="min-w-0 flex-1">
            <b class="block text-sm">{{ c.name }}</b>
            <span class="block text-xs text-ink/60">{{ c.en }} {{ c.han }}</span>
            <TileRow
              v-if="c.groups ?? handExamples[c.id]"
              :groups="c.groups ?? handExamples[c.id]"
              :size="24"
              class="mt-2 max-w-full"
            />
          </span>
          <span class="num text-sm font-bold">+{{ c.vj && jokers > 0 ? c.vj : c.v }}{{ c.per ? `/${c.per}` : '' }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
