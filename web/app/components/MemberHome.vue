<script setup lang="ts">
import type { Card } from '~/components/PlayerCard.vue'

/** Beranda member: kartu, meja yang sedang dimainkan, dan game terakhir. */
interface Home extends Card { active_table: string | null, history: { id: number, table_name: string | null, hands: number, wins: number, started_at: string, points: number }[] }

const { post } = useApi()
const { memberLogout } = useSession()
const { logo, name: venue } = useVenue()
const toast = useToast()
const { data: card, reload } = usePoll<Home>('/member/card', 15000)
const picking = ref(false)
const AVATARS = ['chun', 'hatsu', 'haku', 'east', 'south', 'west', 'north']

async function setAvatar(a: string): Promise<void> {
  try {
    await post('/member/avatar', { avatar: a })
    picking.value = false
    await reload()
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
  }
}
async function logout(): Promise<void> {
  await memberLogout()
  await navigateTo('/masuk')
}
</script>

<template>
  <div class="pt-5">
    <template v-if="card">
      <!-- Kartu member: warna tema, logo venue, ubin pemain, dan tombol besar ke meja. -->
      <section
        class="bg-tema relative overflow-hidden rounded-3xl p-5 shadow-[0_10px_24px_rgb(var(--tema-rgb)/.30)]"
        aria-label="Kartu member"
      >
        <span
          class="pointer-events-none absolute -right-6 -bottom-10 font-serif text-[10rem] leading-none font-bold text-white/8 select-none"
          aria-hidden="true"
        >東</span>
        <div class="relative flex items-start justify-between gap-3">
          <img
            :src="logo"
            alt=""
            class="h-12 w-auto rounded-xl bg-white/95 p-1"
          >
          <button
            aria-label="Ganti ubin"
            class="active:translate-y-0.5"
            @click="picking = !picking"
          >
            <TileAvatar
              :id="card.avatar"
              :size="64"
            />
          </button>
        </div>
        <p class="relative mt-3 truncate text-sm text-white/80">
          Member {{ venue }}
        </p>
        <h1 class="relative font-display text-4xl leading-tight font-extrabold break-words">
          {{ card.nickname }}
        </h1>
        <NuxtLink
          :to="card.active_table ? `/m/${card.active_table}` : '/scan'"
          class="relative mt-4 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-extrabold text-[var(--tema-deep)] shadow-[0_4px_0_rgb(0_0_0/.18)] active:translate-y-0.5"
        >
          <UIcon
            :name="card.active_table ? 'i-lucide-grid-2x2' : 'i-lucide-scan-line'"
            class="size-6"
          /> {{ card.active_table ? 'Kembali ke meja' : 'Scan QR meja' }}
        </NuxtLink>
        <p class="relative mt-2 text-center text-xs text-white/80">
          {{ card.active_table ? 'Meja kamu masih jalan.' : 'QR-nya ada di meja. Skor langsung tercatat.' }}
        </p>
      </section>

      <div
        v-if="picking"
        class="mt-4 panel p-3"
      >
        <p class="mb-3 text-sm font-semibold">
          Pilih ubin kamu
        </p>
        <div class="flex flex-wrap gap-3">
          <button
            v-for="a in AVATARS"
            :key="a"
            :aria-label="`Ubin ${a}`"
            @click="setAvatar(a)"
          >
            <TileAvatar
              :id="a"
              :size="46"
            />
          </button>
        </div>
      </div>

      <PlayerCard
        :card="card"
        compact
        class="mt-4"
      />

      <section class="mt-6 panel p-4">
        <h2 class="mb-1 text-lg font-bold">
          Game terakhir
        </h2>
        <p
          v-if="!card.history.length"
          class="text-sm text-tile/75"
        >
          Belum ada game. Skor kamu muncul di sini setelah hand pertama dicatat.
        </p>
        <ul
          v-else
          class="divide-y divide-[var(--tema-line)]"
        >
          <li
            v-for="h in card.history.slice(0, 8)"
            :key="h.id"
            class="flex justify-between py-2.5"
          >
            <span class="text-sm">{{ h.table_name || 'Acara' }}, {{ h.hands }} hand, {{ h.wins }} menang<br><span class="text-tile/65">{{ tanggal(h.started_at) }}</span></span>
            <b
              class="num text-lg"
              :class="Number(h.points) > 0 ? 'text-jade' : 'text-tile/70'"
            >{{ fmtPoin(Number(h.points)) }}</b>
          </li>
        </ul>
      </section>
      <PlayerShortcuts class="mt-6" />
      <ThemePicker class="mt-6" />
      <button
        type="button"
        class="mt-6 flex w-full min-h-14 items-center gap-3 panel px-4 text-left font-semibold"
        @click="logout"
      >
        <span class="ikon-tema"><UIcon
          name="i-lucide-log-out"
          class="size-5"
        /></span>
        Bukan {{ card.nickname }}? Keluar
      </button>
    </template>
  </div>
</template>
