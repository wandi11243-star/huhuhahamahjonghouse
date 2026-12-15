<script setup lang="ts">
definePageMeta({ layout: 'player' })

interface Player { member_id: number, nickname: string, avatar: string, status: string }
interface Seat { seat: number, nickname: string | null, points: number }
interface RoundTable { id: number, table_name: string | null, hands: number, seats: Seat[] }
interface Round { number: number, status?: string, tables: RoundTable[] }
interface Standing { member_id: number, nickname: string, avatar: string, points: number, wins: number, best: number, rank: number }
interface Detail {
  id: number
  name: string
  status: string
  starts_at: string
  rule: string
  round_count: number
  hands_per_round: number
  max_players: number
  prize: string
  note: string
  public_signup: number | boolean
  me: string | null
  logged_in: boolean
  counts: { daftar: number, hadir: number }
  players: Player[]
  standing: Standing[]
  rounds: Round[]
}

const route = useRoute()
const id = String(route.params.id)
const { post } = useApi()
const { data: e, reload, error } = usePoll<Detail>(`/public/events/${id}`, 15000)
const err = ref('')
const STATUS: Record<string, [string, string]> = { daftar: ['Pendaftaran dibuka', 'bg-gold text-ink'], main: ['Sedang main', 'bg-red-dot text-white'], selesai: ['Selesai', 'bg-felt-deep text-tile'] }
const when = (v: string): string => new Date(parseServerTime(v)).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')

async function act(path: 'signup' | 'cancel'): Promise<void> {
  err.value = ''
  if (!e.value?.logged_in) {
    await navigateTo({ path: '/masuk', query: { next: `/acara/${id}` } })
    return
  }
  try {
    await post(`/public/events/${id}/${path}`)
    await reload()
  }
  catch (x) {
    err.value = (x as Error).message
  }
}
</script>

<template>
  <div class="pt-5">
    <NuxtLink
      to="/acara"
      class="btn btn-sm btn-ghost"
    >
      Semua acara
    </NuxtLink>
    <p
      v-if="error"
      role="alert"
      class="mt-3 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ error.message }}
    </p>
    <template v-if="e">
      <section class="tile mt-3 p-5">
        <span
          class="rounded-full px-2.5 py-1 text-xs font-bold"
          :class="(STATUS[e.status] ?? STATUS.selesai)![1]"
        >{{ (STATUS[e.status] ?? STATUS.selesai)![0] }}</span>
        <h1 class="mt-2 text-3xl font-extrabold leading-tight">
          {{ e.name }}
        </h1>
        <p class="mt-1 text-sm">
          {{ when(e.starts_at) }}
        </p>
        <dl class="mt-4 grid grid-cols-3 gap-2 text-center">
          <div class="rounded-xl bg-pos p-2">
            <dt class="text-xs">
              Aturan
            </dt><dd class="text-sm font-bold">
              {{ e.rule }}
            </dd>
          </div>
          <div class="rounded-xl bg-pos p-2">
            <dt class="text-xs">
              Ronde
            </dt><dd class="num font-bold">
              {{ e.round_count }} × {{ e.hands_per_round }} hand
            </dd>
          </div>
          <div class="rounded-xl bg-pos p-2">
            <dt class="text-xs">
              Pemain
            </dt><dd class="num font-bold">
              {{ e.counts.daftar }}/{{ e.max_players }}
            </dd>
          </div>
        </dl>
        <p
          v-if="e.prize"
          class="mt-3 text-sm"
        >
          <b>Hadiah:</b> {{ e.prize }}
        </p>
        <p
          v-if="e.note"
          class="mt-1 text-sm"
        >
          {{ e.note }}
        </p>
        <div
          v-if="e.status === 'daftar' && e.public_signup"
          class="mt-4"
        >
          <template v-if="e.me && e.me !== 'batal'">
            <p class="rounded-xl bg-jade px-3 py-2 text-sm font-semibold text-white">
              Kamu sudah terdaftar{{ e.me === 'hadir' ? ' dan tercatat hadir' : '' }}.
            </p>
            <UButton
              v-if="e.me === 'daftar'"
              block
              color="neutral"
              variant="soft"
              class="mt-2"
              @click="act('cancel')"
            >
              Batal ikut
            </UButton>
          </template>
          <UButton
            v-else
            block
            size="lg"
            :disabled="e.counts.daftar >= e.max_players"
            @click="act('signup')"
          >
            {{ e.counts.daftar >= e.max_players ? 'Kuota penuh' : e.logged_in ? 'Daftar ikut' : 'Masuk untuk daftar' }}
          </UButton>
        </div>
        <p
          v-if="err"
          role="alert"
          class="mt-3 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
        >
          {{ err }}
        </p>
      </section>

      <section
        v-if="e.standing.length"
        class="mt-6"
      >
        <h2 class="mb-2 text-xl font-bold">
          Klasemen
        </h2>
        <ol class="space-y-1">
          <li
            v-for="r in e.standing"
            :key="r.member_id"
            class="flex items-center gap-3 rounded-xl bg-felt-deep px-3 py-2"
          >
            <span
              class="num grid size-8 place-items-center rounded-full text-sm font-bold"
              :class="r.rank === 1 ? 'bg-gold text-ink' : 'bg-felt'"
            >{{ r.rank }}</span>
            <TileAvatar
              :id="r.avatar"
              :size="24"
            />
            <span class="flex-1 truncate font-semibold">{{ r.nickname }}<span class="block text-xs font-normal text-tile/70">{{ r.wins }} menang<template v-if="r.best">, terbaik {{ r.best }} poin</template></span></span>
            <b class="num text-lg">{{ fmt(Number(r.points)) }}</b>
          </li>
        </ol>
      </section>

      <section
        v-for="r in e.rounds"
        :key="r.number"
        class="mt-6"
      >
        <h2 class="mb-2 text-xl font-bold">
          Ronde {{ r.number }} <span
            v-if="r.status === 'main'"
            class="text-sm font-normal text-gold"
          >sedang main</span>
        </h2>
        <div class="grid gap-2">
          <div
            v-for="t in r.tables"
            :key="t.id"
            class="rounded-xl bg-felt-deep p-3"
          >
            <p class="text-sm font-semibold">
              {{ t.table_name }} <span class="font-normal text-tile/70">{{ t.hands }} hand</span>
            </p>
            <ul class="mt-1 grid grid-cols-2 gap-x-3 text-sm">
              <li
                v-for="s in t.seats"
                :key="s.seat"
                class="flex justify-between"
              >
                <span class="truncate">{{ s.nickname }}</span><b class="num">{{ fmt(s.points) }}</b>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section
        v-if="e.status === 'daftar' && e.players.length"
        class="mt-6"
      >
        <h2 class="mb-2 text-xl font-bold">
          Yang sudah daftar
        </h2>
        <ul class="flex flex-wrap gap-2">
          <li
            v-for="p in e.players.filter(x => x.status !== 'batal')"
            :key="p.member_id"
            class="flex items-center gap-1.5 rounded-full bg-felt-deep py-1 pl-1 pr-3 text-sm"
          >
            <TileAvatar
              :id="p.avatar"
              :size="20"
            />{{ p.nickname }}
          </li>
        </ul>
      </section>
      <p class="mt-8 text-xs text-tile/70">
        Skor hanya untuk peringkat. Tidak ada taruhan atau hadiah uang.
      </p>
    </template>
  </div>
</template>
