<script setup lang="ts">
import { countHand } from '~/data/lessons'
import type { Block } from '~/data/lessons'
import { WIND_NAMES, combosFor, handScores, hkTable, ruleDef } from '~/utils/mahjong'
import { handExamples } from '~/utils/hand-examples'

/** Satu bagian isi pelajaran. Semua angka skor dihitung mesin yang sama dengan meja. */
const props = defineProps<{ b: Block }>()

/** **tebal** menjadi potongan teks, tanpa memasukkan HTML. */
const parts = (s: string): { t: string, bold: boolean }[] => s.split('**').map((t, i) => ({ t, bold: i % 2 === 1 }))
const Rich = (p: { s: string }) => parts(p.s).map(x => (x.bold ? h('b', x.t) : x.t))
Rich.props = ['s']

const faan = computed(() => {
  if (!('faan' in props.b)) {
    return []
  }
  const d = ruleDef(props.b.faan)
  return hkTable(d).map((v, i) => [i, v] as const).filter(([i]) => i >= d.minFaan)
})
const skor = computed(() => {
  if (!('skor' in props.b)) {
    return []
  }
  const { rule, faan: f, winner, from, dealer } = props.b.skor
  return handScores(rule, { winner, from: from ?? null, faan: f, dealer: dealer ?? null })
})
const nilai = computed(() => {
  if (!('nilai' in props.b)) {
    return []
  }
  const all = combosFor(props.b.nilai.rule)
  return props.b.nilai.ids.flatMap(id => (all[id] ? [{ ...all[id], ex: handExamples[id] }] : []))
})
const unit = computed(() => {
  const r = 'nilai' in props.b ? props.b.nilai.rule : 'hitung' in props.b ? props.b.hitung.rule : 'hk18'
  return ruleDef(r).combos === 'hk' ? 'faan' : 'poin'
})
const hitung = computed(() => {
  if (!('hitung' in props.b)) {
    return null
  }
  return countHand(props.b.hitung)
})
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n))
</script>

<template>
  <h2
    v-if="'h' in b"
    class="!mt-7 font-display text-2xl font-extrabold"
  >
    {{ b.h }}
  </h2>
  <p v-else-if="'p' in b">
    <Rich :s="b.p" />
  </p>
  <ul
    v-else-if="'ul' in b"
    class="list-disc space-y-2 pl-5 marker:text-[var(--tema)]"
  >
    <li
      v-for="s in b.ul"
      :key="s"
    >
      <Rich :s="s" />
    </li>
  </ul>
  <ol
    v-else-if="'ol' in b"
    class="space-y-2"
  >
    <li
      v-for="(s, i) in b.ol"
      :key="s"
      class="flex gap-3"
    >
      <span class="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--tema-soft)] text-sm font-bold text-[var(--tema)]">{{ i + 1 }}</span>
      <span class="pt-0.5"><Rich :s="s" /></span>
    </li>
  </ol>
  <p
    v-else-if="'tip' in b"
    class="flex gap-3 rounded-2xl bg-[var(--tema-soft)] p-4"
  >
    <UIcon
      name="i-lucide-lightbulb"
      class="mt-0.5 size-5 shrink-0 text-[var(--tema)]"
    />
    <span><Rich :s="b.tip" /></span>
  </p>
  <div
    v-else-if="'table' in b"
    class="panel overflow-x-auto"
  >
    <table class="w-full text-left text-sm">
      <thead class="bg-[var(--tema-soft)]">
        <tr>
          <th
            v-for="c in b.table.head"
            :key="c"
            scope="col"
            class="px-3 py-2.5 font-bold"
          >
            {{ c }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--tema-line)]">
        <tr
          v-for="(r, i) in b.table.rows"
          :key="i"
        >
          <td
            v-for="(c, j) in r"
            :key="j"
            class="px-3 py-2.5 align-top"
            :class="j === 0 ? 'font-semibold' : ''"
          >
            {{ c }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <figure
    v-else-if="'tiles' in b"
    class="panel p-4"
  >
    <TileRow
      :groups="b.tiles"
      :size="46"
    />
    <figcaption
      v-if="b.cap"
      class="mt-3 text-sm text-tile/80"
    >
      {{ b.cap }}
    </figcaption>
  </figure>
  <dl
    v-else-if="'faan' in b"
    class="grid grid-cols-4 gap-2 sm:grid-cols-6"
  >
    <div
      v-for="[f, v] in faan"
      :key="f"
      class="panel px-2 py-2.5 text-center"
    >
      <dt class="text-xs text-tile/75">
        {{ f }} faan
      </dt>
      <dd class="font-display text-lg font-extrabold tabular-nums">
        {{ v }}
      </dd>
    </div>
  </dl>
  <figure
    v-else-if="'skor' in b"
    class="panel p-4"
  >
    <figcaption class="mb-3 text-sm font-semibold">
      {{ b.cap }}
    </figcaption>
    <dl class="grid grid-cols-4 gap-2">
      <div
        v-for="(n, i) in skor"
        :key="i"
        class="rounded-xl px-1 py-2.5 text-center"
        :class="i === b.skor.winner ? 'bg-[var(--tema)] text-white' : 'bg-[var(--tema-soft)]'"
      >
        <dt class="text-xs">
          {{ WIND_NAMES[i] }}
        </dt>
        <dd class="font-display text-xl font-extrabold tabular-nums">
          {{ signed(n) }}
        </dd>
      </div>
    </dl>
  </figure>
  <ul
    v-else-if="'nilai' in b"
    class="panel divide-y divide-[var(--tema-line)]"
  >
    <li
      v-for="c in nilai"
      :key="c.id"
      class="p-4"
    >
      <div class="flex items-baseline justify-between gap-3">
        <b>{{ c.name }}</b>
        <span class="shrink-0 font-bold tabular-nums text-[var(--tema)]">{{ c.v }} {{ unit }}<span
          v-if="c.vj"
          class="block text-right text-xs font-semibold text-tile/75"
        >{{ c.vj }} dengan joker</span></span>
      </div>
      <TileRow
        v-if="c.ex"
        class="mt-2"
        :groups="c.ex"
        :size="30"
      />
    </li>
  </ul>
  <figure
    v-else-if="'hitung' in b && hitung"
    class="panel p-4"
  >
    <TileRow
      :groups="b.hitung.tiles"
      :size="42"
    />
    <figcaption class="mt-3 text-sm text-tile/80">
      {{ b.cap }}
    </figcaption>
    <ul class="mt-3 divide-y divide-[var(--tema-line)] border-t border-[var(--tema-line)] text-sm">
      <li
        v-for="l in hitung.lines"
        :key="l.id"
        class="flex justify-between gap-3 py-2"
      >
        <span>{{ l.name }}{{ l.n > 1 ? ` × ${l.n}` : '' }}</span>
        <b class="tabular-nums">+{{ l.points }}</b>
      </li>
      <li class="flex justify-between gap-3 py-2 text-base font-bold">
        <span>Jumlah</span>
        <span class="tabular-nums text-[var(--tema)]">{{ hitung.faan }} {{ unit }}</span>
      </li>
    </ul>
  </figure>
  <NuxtLink
    v-else-if="'link' in b"
    :to="b.link"
    class="btn btn-soft inline-flex min-h-12 items-center gap-2"
  >
    {{ b.label }}
    <UIcon
      name="i-lucide-arrow-right"
      class="size-4"
    />
  </NuxtLink>
</template>
