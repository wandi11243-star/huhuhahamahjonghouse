<script setup lang="ts">
interface Row { member_id: number, nickname: string, avatar: string, points: number, games: number, wins: number, rank: number, playing: boolean }

const period = ref<'malam' | 'bulan'>('malam')
const { get } = useApi()
const data = ref<{ rule: string, rows: Row[] } | null>(null)

async function load(): Promise<void> {
  try {
    data.value = await get('/public/leaderboard', { period: period.value })
  }
  catch {
    data.value = null
  }
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void load()
  timer = setInterval(load, 15000)
})
onBeforeUnmount(() => clearInterval(timer))
watch(period, load)
const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
</script>

<template>
  <section class="tile p-4 text-ink">
    <div class="flex items-center justify-between gap-2">
      <h2 class="flex items-center gap-2 text-xl font-extrabold">
        <UIcon name="i-lucide-trophy" /> Peringkat
      </h2><span class="text-xs text-ink/60">{{ data?.rule }}</span>
    </div>
    <div class="my-3 grid grid-cols-2 gap-1 rounded-full bg-pos p-1">
      <button
        v-for="[k, l] in ([['malam', 'Malam ini'], ['bulan', 'Bulan ini']] as const)"
        :key="k"
        class="rounded-full py-1.5 text-sm font-semibold"
        :class="period === k ? 'bg-felt text-tile' : ''"
        @click="period = k"
      >
        {{ l }}
      </button>
    </div>
    <ol class="space-y-1">
      <li
        v-for="r in (data?.rows ?? []).slice(0, 10)"
        :key="r.member_id"
        class="flex items-center gap-3 rounded-xl px-2 py-2"
      >
        <span
          class="num grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold"
          :class="r.rank === 1 ? 'bg-gold text-ink' : 'bg-pos'"
        >{{ r.rank }}</span>
        <TileAvatar
          :id="r.avatar"
          :size="26"
        />
        <NuxtLink
          :to="`/p/${encodeURIComponent(r.nickname)}`"
          class="min-w-0 flex-1"
        >
          <b class="block truncate">{{ r.nickname }}</b>
          <span class="text-xs text-ink/60">{{ r.games }} game, {{ r.wins }} menang</span>
        </NuxtLink>
        <b class="num text-lg">{{ fmt(Number(r.points)) }}</b>
      </li>
      <li
        v-if="data && !data.rows.length"
        class="py-3 text-sm text-ink/70"
      >
        Belum ada skor di periode ini.
      </li>
    </ol>
    <NuxtLink
      to="/ranking"
      class="mt-2 block text-center text-sm font-semibold underline"
    >
      Lihat semua
    </NuxtLink>
  </section>
</template>
