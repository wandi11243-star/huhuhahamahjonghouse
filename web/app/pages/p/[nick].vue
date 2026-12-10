<script setup lang="ts">
import type { Card } from '~/components/PlayerCard.vue'

definePageMeta({ layout: 'player' })

const route = useRoute()
const { data, error } = usePoll<Card>(`/public/player/${encodeURIComponent(String(route.params.nick))}`, 15000)
</script>

<template>
  <div class="pt-5">
    <p
      v-if="error"
      class="tile mt-5 p-4"
    >
      Pemain ini tidak ditemukan.
    </p>
    <div
      v-if="data"
      class="mt-3"
    >
      <PlayerCard :card="data" />
    </div>
    <NuxtLink
      to="/ranking"
      class="mt-6 block text-center text-sm underline"
    >
      Lihat ranking
    </NuxtLink>
  </div>
</template>
