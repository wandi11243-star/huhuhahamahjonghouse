<script setup lang="ts">
import { tanggal } from '~/utils/format'

/** Pilih member dulu, baru hand miliknya dibuka. Yang terakhir main ada di atas. */
interface Row { id: number, nickname: string, name: string, avatar: string | null, hands: number, last_at: string }

const { rows, meta, page, filters, error, loading } = useList<Row>('/pos/hands/members', { q: '' })
</script>

<template>
  <div>
    <input
      v-model="filters.q"
      type="search"
      class="field mb-3 w-full sm:max-w-sm"
      aria-label="Cari member"
      placeholder="Cari nama atau nomor HP"
      maxlength="60"
    >
    <KitErr :msg="error" />
    <KitSkel
      v-if="!rows && !error"
      :count="6"
    />
    <KitEmpty v-if="rows && !rows.length">
      {{ filters.q ? 'Tidak ada member yang cocok, atau ia belum pernah main.' : 'Belum ada member yang main.' }}
    </KitEmpty>
    <ul
      v-if="rows?.length"
      class="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3"
      :class="loading ? 'opacity-60' : ''"
    >
      <li
        v-for="m in rows"
        :key="m.id"
      >
        <NuxtLink
          :to="{ path: '/pos/game', query: { tab: 'hand', member: m.id } }"
          class="flex h-full items-center gap-3 rounded-2xl bg-white p-4 hover:bg-tile-dim"
        >
          <TileAvatar
            :id="m.avatar ?? undefined"
            :size="36"
          />
          <span class="min-w-0 flex-1">
            <b class="block truncate">{{ m.nickname }}</b>
            <span class="block truncate text-sm text-ink/70">Terakhir main {{ tanggal(m.last_at) }}</span>
          </span>
          <span class="num shrink-0 font-semibold">{{ m.hands.toLocaleString('id-ID') }} hand</span>
          <UIcon
            name="i-lucide-chevron-right"
            class="size-4 shrink-0 text-ink/60"
          />
        </NuxtLink>
      </li>
    </ul>
    <KitPager
      v-model="page"
      :meta="meta"
      :busy="loading"
      unit="member"
    />
    <p class="mt-3 text-sm text-ink/70">
      Tamu tanpa akun tidak ada di daftar ini. Hand mereka bisa dibuka dari tab Riwayat game.
    </p>
  </div>
</template>
