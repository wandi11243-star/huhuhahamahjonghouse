<script setup lang="ts">
import { jam, tanggal } from '~/utils/format'
import type { HandRow } from '~/types/game'

/** Satu hand untuk staf: gambar ubin, kombinasi, dan skor tiap pemain. Tombolnya diisi halaman yang memakai. */
withDefaults(defineProps<{ h: HandRow & { voided_by?: string | null }, where?: string, seats?: number[] }>(), { where: '', seats: () => [] })
const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
</script>

<template>
  <article class="space-y-2">
    <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
      <div class="min-w-0 flex-1 basis-56">
        <p class="font-semibold">
          <span class="num text-ink/60">#{{ h.number }}</span> {{ h.title }}<span
            v-if="h.faan"
            class="num text-ink/70"
          > · {{ h.faan }} poin</span>
        </p>
        <p class="num text-sm text-ink/60">
          <template v-if="where">
            {{ where }},
          </template>{{ tanggal(h.occurred_at) }} {{ jam(h.occurred_at) }}, dicatat {{ h.by || 'staf' }}
        </p>
      </div>
      <KitPill
        v-if="h.status === 'tunda'"
        tone="gold"
      >
        Menunggu cek
      </KitPill>
      <KitPill
        v-if="h.status === 'batal'"
        tone="red"
      >
        Dihapus
      </KitPill>
      <div class="flex flex-wrap gap-2">
        <slot />
      </div>
    </div>
    <div :class="h.status === 'batal' ? 'opacity-50' : ''">
      <TileRow
        v-if="h.tiles?.length"
        :tiles="h.tiles"
        :size="28"
      />
      <p
        v-if="h.lines.length"
        class="mt-1 text-sm text-ink/70"
      >
        {{ h.lines.map(l => `${l.name} ${l.points}`).join(', ') }}
      </p>
      <dl class="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <div
          v-for="(v, i) in h.scores"
          :key="i"
          class="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-pos px-2.5 py-1.5"
          :class="seats.includes(i) ? 'ring-2 ring-felt' : ''"
        >
          <dt class="truncate text-sm">
            {{ h.names[i] }}
          </dt>
          <dd
            class="num font-bold"
            :class="v > 0 ? 'text-bamboo' : v < 0 ? 'text-red-dot' : 'text-ink/50'"
          >
            {{ fmt(v) }}
          </dd>
        </div>
      </dl>
    </div>
    <p
      v-if="h.status === 'batal' && h.void_reason"
      class="text-sm text-red-dot"
    >
      Dihapus{{ h.voided_by ? ` oleh ${h.voided_by}` : '' }}: {{ h.void_reason }}
    </p>
  </article>
</template>
