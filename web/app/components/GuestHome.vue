<script setup lang="ts">
import { RULESETS } from '~/utils/mahjong'

/** Beranda tamu: berapa meja kosong, cara mulai main, dan peringkat bulan ini. Tanpa masuk akun. */
interface Home { tables: number, free: number, rule: string }
interface Board { rows: { member_id: number, nickname: string, avatar: string, points: number, rank: number }[] }

const { logo, name: venue } = useVenue()
const { data: home } = usePoll<Home>('/public/home', 30000)
const { data: board } = usePoll<Board>('/public/leaderboard?period=bulan', 60000)
const rule = computed(() => (home.value ? RULESETS[home.value.rule] : undefined))
const top = computed(() => board.value?.rows.slice(0, 5) ?? [])
</script>

<template>
  <div class="pt-6">
    <header class="flex items-center gap-3 md:hidden">
      <img
        :src="logo"
        alt=""
        class="h-14 w-auto"
      >
      <p class="font-display text-lg font-extrabold leading-tight">
        {{ venue }}
      </p>
    </header>
    <h1 class="mt-5 font-display text-4xl font-extrabold">
      Main malam ini?
    </h1>

    <section
      v-if="home"
      class="tile mt-4 p-5"
    >
      <p class="flex items-baseline gap-2">
        <b class="num font-display text-5xl font-extrabold">{{ home.free }}</b>
        <span class="text-lg font-bold">dari {{ home.tables }} meja kosong</span>
      </p>
      <p
        v-if="rule"
        class="mt-1 text-sm text-ink/70"
      >
        {{ rule.minFaan ? `Aturan ${rule.name}, minimal ${rule.minFaan} poin untuk menang` : `Aturan ${rule.name}` }}
      </p>
    </section>

    <section class="mt-4 flex items-start gap-3 rounded-2xl border-2 border-dashed border-tile/40 p-4">
      <UIcon
        name="i-lucide-qr-code"
        class="size-8 shrink-0 text-gold"
      />
      <p class="text-sm">
        <b class="block text-base">Sudah duduk? Scan QR di meja</b>
        Pakai kamera HP, atau tempel HP ke stiker NFC. Skor langsung tercatat di keempat HP.
      </p>
    </section>

    <div class="mt-4 grid grid-cols-2 gap-2">
      <NuxtLink
        to="/masuk?mode=daftar"
        class="btn btn-gold min-h-12 justify-center"
      >
        Daftar gratis
      </NuxtLink>
      <NuxtLink
        to="/masuk"
        class="btn btn-soft min-h-12 justify-center"
      >
        Sudah member
      </NuxtLink>
    </div>

    <section class="mt-7">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-xl font-bold">
          Peringkat bulan ini
        </h2>
        <NuxtLink
          to="/ranking"
          class="py-2 text-sm underline"
        >
          Semua
        </NuxtLink>
      </div>
      <ol
        v-if="top.length"
        class="space-y-1"
      >
        <li
          v-for="r in top"
          :key="r.member_id"
          class="flex items-center gap-3 rounded-xl bg-felt-deep px-3 py-2"
        >
          <b
            class="num grid size-8 shrink-0 place-items-center rounded-full text-sm"
            :class="r.rank === 1 ? 'bg-gold text-ink' : 'bg-felt'"
          >{{ r.rank }}</b>
          <TileAvatar
            :id="r.avatar"
            :size="24"
          />
          <span class="flex-1 min-w-0 truncate font-semibold">{{ r.nickname }}</span>
          <b class="num">{{ fmtPoin(Number(r.points)) }}</b>
        </li>
      </ol>
      <p
        v-else-if="board"
        class="text-sm text-tile/80"
      >
        Belum ada skor bulan ini. Jadilah yang pertama.
      </p>
    </section>

    <PlayerShortcuts class="mt-7" />
    <p class="mt-6 text-center text-xs text-tile/60">
      Hanya untuk mencatat skor, bukan taruhan.
    </p>
  </div>
</template>
