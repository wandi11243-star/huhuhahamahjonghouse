<script setup lang="ts">
import { RULESETS } from '~/utils/mahjong'

/** Beranda tamu: berapa meja kosong, cara mulai main, dan peringkat bulan ini. Tanpa masuk akun. */
interface Home { tables: number, free: number, rule: string }
interface Board { rows: { member_id: number, nickname: string, avatar: string, points: number, rank: number }[] }

const { data: home } = usePoll<Home>('/public/home', 30000)
const { data: board } = usePoll<Board>('/public/leaderboard?period=bulan', 60000)
const rule = computed(() => (home.value ? RULESETS[home.value.rule] : undefined))
const top = computed(() => board.value?.rows.slice(0, 5) ?? [])
</script>

<template>
  <div class="pt-5">
    <!-- Kartu sambutan: warna tema, meja kosong, dan tombol besar untuk scan meja. -->
    <section
      class="bg-tema relative overflow-hidden rounded-3xl p-5 shadow-[0_10px_24px_rgb(var(--tema-rgb)/.30)]"
      aria-label="Main malam ini"
    >
      <span
        class="pointer-events-none absolute -right-6 -bottom-10 font-serif text-[10rem] leading-none font-bold text-white/8 select-none"
        aria-hidden="true"
      >中</span>
      <h1 class="relative font-display text-4xl font-extrabold">
        Main malam ini?
      </h1>
      <p
        v-if="home"
        class="relative mt-1 flex items-baseline gap-2"
      >
        <b class="num font-display text-5xl font-extrabold">{{ home.free }}</b>
        <span class="text-lg font-bold">dari {{ home.tables }} meja kosong</span>
      </p>
      <p
        v-if="rule"
        class="relative text-sm text-white/80"
      >
        {{ rule.minFaan ? `Aturan ${rule.name}, minimal ${rule.minFaan} poin untuk menang` : `Aturan ${rule.name}` }}
      </p>
      <NuxtLink
        to="/scan"
        class="relative mt-4 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-extrabold text-[var(--tema-deep)] shadow-[0_4px_0_rgb(0_0_0/.18)] active:translate-y-0.5"
      >
        <UIcon
          name="i-lucide-scan-line"
          class="size-6"
        /> Scan QR meja
      </NuxtLink>
      <p class="relative mt-2 text-center text-xs text-white/80">
        QR-nya ada di meja. Skor langsung tercatat di keempat HP.
      </p>
    </section>

    <NuxtLink
      to="/masuk?mode=daftar"
      class="mt-4 flex min-h-18 items-center gap-3 panel p-4"
    >
      <span class="ikon-tema"><UIcon
        name="i-lucide-user-plus"
        class="size-5"
      /></span>
      <span class="min-w-0 flex-1">
        <b class="block">Daftar member, gratis</b>
        <span class="block text-xs text-tile/70">Skor masuk peringkat dan bisa dilihat kapan saja.</span>
      </span>
      <UIcon
        name="i-lucide-chevron-right"
        class="size-5 shrink-0 text-tile/50"
      />
    </NuxtLink>

    <section class="mt-6 panel p-4">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-lg font-bold">
          Peringkat bulan ini
        </h2>
        <NuxtLink
          to="/ranking"
          class="flex items-center gap-1 text-sm font-bold text-[var(--tema)]"
        >
          Semua <UIcon
            name="i-lucide-chevron-right"
            class="size-4"
          />
        </NuxtLink>
      </div>
      <ol
        v-if="top.length"
        class="divide-y divide-[var(--tema-line)]"
      >
        <li
          v-for="r in top"
          :key="r.member_id"
          class="flex items-center gap-3 py-2"
        >
          <b
            class="num grid size-8 shrink-0 place-items-center rounded-full text-sm"
            :class="r.rank === 1 ? 'bg-gold text-ink' : 'bg-[var(--tema-soft)] text-[var(--tema)]'"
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
        class="text-sm text-tile/75"
      >
        Belum ada skor bulan ini. Jadilah yang pertama.
      </p>
    </section>

    <PlayerShortcuts class="mt-6" />
    <ThemePicker class="mt-6" />
    <p class="mt-6 text-center text-xs text-tile/60">
      Hanya untuk mencatat skor, bukan taruhan.
    </p>
  </div>
</template>
