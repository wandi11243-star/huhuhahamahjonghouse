<script setup lang="ts">
import type { Card } from '~/components/PlayerCard.vue'

definePageMeta({ layout: 'player', middleware: 'member' })

interface Home extends Card { active_table: string | null, history: { id: number, table_name: string | null, hands: number, wins: number, started_at: string, points: number }[] }

const { post } = useApi()
const { memberLogout } = useSession()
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
    <header class="flex items-center justify-between">
      <h1 class="font-display text-2xl font-extrabold">
        Huhu Haha
      </h1>
      <button
        aria-label="Keluar"
        class="p-2 text-tile/80"
        @click="logout"
      >
        <UIcon
          name="i-lucide-log-out"
          class="size-5"
        />
      </button>
    </header>
    <template v-if="card">
      <PlayerCard
        :card="card"
        editable
        @avatar="picking = !picking"
      />
      <div
        v-if="picking"
        class="mt-4 rounded-2xl bg-felt-deep p-3"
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
      <NuxtLink
        v-if="card.active_table"
        :to="`/m/${card.active_table}`"
        class="tile mt-6 flex items-center gap-3 p-4 text-lg font-bold"
      >
        <UIcon name="i-lucide-nfc" /> Kembali ke meja
      </NuxtLink>
      <div
        v-else
        class="mt-6 flex items-center gap-3 rounded-2xl border-2 border-dashed border-tile/40 p-4"
      >
        <UIcon
          name="i-lucide-nfc"
          class="shrink-0"
        />
        <p class="text-sm">
          Di meja, tempel HP ke stiker NFC atau scan QR untuk mulai mencatat skor.
        </p>
      </div>
      <section class="mt-7">
        <h3 class="mb-2 text-xl font-bold">
          Game terakhir
        </h3>
        <p
          v-if="!card.history.length"
          class="text-sm text-tile/80"
        >
          Belum ada game. Skor kamu muncul di sini setelah hand pertama dicatat.
        </p>
        <ul
          v-else
          class="divide-y divide-tile/15"
        >
          <li
            v-for="h in card.history.slice(0, 8)"
            :key="h.id"
            class="flex justify-between py-2.5"
          >
            <span class="text-sm">{{ h.table_name || 'Acara' }}, {{ h.hands }} hand, {{ h.wins }} menang<br><span class="text-tile/70">{{ tanggal(h.started_at) }}</span></span>
            <b
              class="num text-lg"
              :class="Number(h.points) > 0 ? 'text-gold' : 'text-tile/80'"
            >{{ fmtPoin(Number(h.points)) }}</b>
          </li>
        </ul>
      </section>
      <NuxtLink
        to="/acara"
        class="mt-6 flex items-center justify-between rounded-2xl bg-felt-deep p-4 font-semibold"
      >
        Acara dan turnamen <span aria-hidden="true">›</span>
      </NuxtLink>
      <NuxtLink
        to="/aturan"
        class="mt-3 flex items-center justify-between rounded-2xl bg-felt-deep p-4 font-semibold"
      >
        Aturan main dan skor <span aria-hidden="true">›</span>
      </NuxtLink>
    </template>
  </div>
</template>
