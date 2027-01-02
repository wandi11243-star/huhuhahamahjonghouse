<script setup lang="ts">
import type { GameListRow } from '~/types/game'

/** Riwayat game dari semua meja, per halaman. */
const { rows, meta, page, error, loading } = useList<GameListRow>('/pos/games')
</script>

<template>
  <div>
    <KitErr :msg="error" />
    <KitSkel
      v-if="!rows && !error"
      kind="cards"
      :count="4"
    />
    <KitEmpty v-if="rows && !rows.length">
      Belum ada game.
    </KitEmpty>
    <div
      class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      :class="loading ? 'opacity-60' : ''"
    >
      <PosGameCard
        v-for="g in rows ?? []"
        :key="g.id"
        :g="g"
      />
    </div>
    <KitPager
      v-model="page"
      :meta="meta"
      :busy="loading"
      unit="game"
    />
  </div>
</template>
