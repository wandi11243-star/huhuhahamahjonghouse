<script setup lang="ts">
definePageMeta({ layout: 'player' })

interface Ev { id: number, kind: string, name: string, starts_at: string, status: string, players: number, max_players: number, prize: string }

const { data } = usePoll<Ev[]>('/public/events', 30000)
const STATUS: Record<string, [string, string]> = { daftar: ['Pendaftaran dibuka', 'bg-gold text-ink'], main: ['Sedang main', 'bg-red-dot text-white'], selesai: ['Selesai', 'bg-felt-deep text-tile'] }
const when = (v: string): string => new Date(parseServerTime(v)).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
</script>

<template>
  <div class="pt-5">
    <h1 class="mt-4 text-4xl font-extrabold">
      Acara
    </h1>
    <p class="text-sm text-tile/80">
      Turnamen dan main bareng di venue. Hadiah berupa barang atau pengalaman, bukan uang.
    </p>
    <ul class="mt-5 space-y-3">
      <li
        v-for="e in data ?? []"
        :key="e.id"
      >
        <NuxtLink
          :to="`/acara/${e.id}`"
          class="tile block p-4"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="text-xs font-semibold text-felt">
                {{ e.kind === 'turnamen' ? 'Turnamen' : 'Main bareng' }}
              </p>
              <h2 class="text-xl font-extrabold leading-tight">
                {{ e.name }}
              </h2>
            </div>
            <span
              class="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold"
              :class="(STATUS[e.status] ?? STATUS.selesai)![1]"
            >{{ (STATUS[e.status] ?? STATUS.selesai)![0] }}</span>
          </div>
          <p class="mt-2 flex items-center gap-1.5 text-sm">
            <UIcon name="i-lucide-calendar-days" /> {{ when(e.starts_at) }}
          </p>
          <p class="flex items-center gap-1.5 text-sm">
            <UIcon name="i-lucide-users" /> {{ e.players }} dari {{ e.max_players }} pemain
          </p>
          <p
            v-if="e.prize"
            class="flex items-center gap-1.5 text-sm"
          >
            <UIcon name="i-lucide-trophy" /> {{ e.prize }}
          </p>
        </NuxtLink>
      </li>
      <li
        v-if="data && !data.length"
        class="rounded-2xl bg-felt-deep p-4 text-sm"
      >
        Belum ada acara. Pantau halaman ini atau tanya kasir.
      </li>
    </ul>
  </div>
</template>
