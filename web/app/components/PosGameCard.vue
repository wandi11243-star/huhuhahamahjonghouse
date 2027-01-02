<script setup lang="ts">
import type { GameListRow } from '~/types/game'
import { jam, tanggal } from '~/utils/format'
import { RULESETS } from '~/utils/mahjong'

/** Kartu satu game di daftar game untuk staf. */
defineProps<{ g: GameListRow }>()
</script>

<template>
  <NuxtLink
    :to="`/pos/game/${g.id}`"
    class="rounded-2xl p-4"
    :class="g.status === 'main' ? 'bg-felt text-tile' : 'bg-white'"
  >
    <div class="flex items-start justify-between gap-2">
      <h2 class="min-w-0 truncate text-2xl font-extrabold">
        {{ g.table_name || 'Tanpa meja' }}
      </h2>
      <KitPill :tone="g.status === 'main' ? 'gold' : 'soft'">
        {{ g.status === 'main' ? 'Main' : 'Selesai' }}
      </KitPill>
    </div>
    <p class="text-sm opacity-80">
      {{ RULESETS[g.ruleset]?.name ?? g.ruleset }}, {{ g.hands }} hand, mulai {{ tanggal(g.started_at) }} {{ jam(g.started_at) }}{{ g.event_id ? ', acara' : '' }}
    </p>
    <p class="mt-2 truncate text-sm">
      {{ g.players.join(', ') || 'Belum ada pemain' }}
    </p>
  </NuxtLink>
</template>
