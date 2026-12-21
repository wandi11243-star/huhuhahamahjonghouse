<script setup lang="ts">
import { renderSVG } from 'uqr'
import { durasi, fmtPoin, rupiah, tanggal } from '~/utils/format'

definePageMeta({ layout: 'player', middleware: 'member' })

interface Move { id: number, kind: string, label: string, occurred_at: string, amount?: number, minutes?: number, points?: number }
interface Reward { id: number, name: string, points: number, kind: string, minutes: number }
interface Voucher { id: number, code: string, name: string, usable: boolean, expires_at: string | null }
interface Wallet {
  nickname: string
  name: string
  avatar: string
  member_code: string
  balance: number
  points: number
  hours: number
  tier: { key: string, name: string, spend: number, disc: number, next?: { name: string, need: number, disc: number } | null }
  packs: { id: number, name: string, price: number, bonus_points: number }[]
  vouchers: Voucher[]
  rewards: Reward[]
  moves: Move[]
  hour_moves: Move[]
  point_moves: Move[]
  rules: { points_per_rp: number, deposit_max: number, points_visit: number, points_per_hour: number, bonus_from: number, bonus_pct: number }
}

const { post } = useApi()
const { data: w, reload } = usePoll<Wallet>('/member/wallet', 30000)
const ask = ref<Reward | null>(null)
const got = ref<{ kind: string, name: string, code?: string } | null>(null)
const msg = ref('')
const tab = ref<'deposit' | 'jam' | 'poin'>('deposit')
const TIER_BG: Record<string, string> = { gold: 'bg-gold text-ink', silver: 'bg-[#D7DEE3] text-ink', member: 'bg-tile-dim text-ink' }

const qr = computed(() => (w.value?.member_code ? renderSVG(w.value.member_code, { border: 1 }) : ''))
const moves = computed(() => (w.value ? { deposit: w.value.moves, jam: w.value.hour_moves, poin: w.value.point_moves }[tab.value] : []))
const goal = computed(() => (w.value?.tier.next ? w.value.tier.spend + w.value.tier.next.need : (w.value?.tier.spend ?? 0)))
const valueOf = (x: Move): number => (tab.value === 'deposit' ? x.amount : tab.value === 'jam' ? x.minutes : x.points) ?? 0
const TABS = [['deposit', 'Deposit'], ['jam', 'Jam main'], ['poin', 'Poin']] as const
const TAB_NOTE = { deposit: 'Uang yang kamu titipkan di kasir untuk bayar tagihan.', jam: 'Jam main prabayar untuk bayar sewa meja.', poin: 'Poin yang kamu kumpulkan dan pakai untuk tukar hadiah.' }
/** Poin dari main tercatat sebagai "2 jam main"; diperjelas supaya tidak tertukar dengan riwayat jam main. */
const moveLabel = (x: Move): string => {
  if (tab.value !== 'poin') {
    return x.label
  }
  return ({ jam: `Main ${x.label}`, datang: 'Datang ke venue', game: `Main ${x.label}` } as Record<string, string>)[x.kind] ?? x.label
}
const moveValue = (x: Move): string => {
  const v = valueOf(x)
  const sign = v > 0 ? '+' : v < 0 ? '-' : ''
  const abs = Math.abs(v)
  return sign + (tab.value === 'deposit' ? rupiah(abs) : tab.value === 'jam' ? durasi(abs) : `${abs} poin`)
}

async function redeem(r: Reward): Promise<void> {
  msg.value = ''
  try {
    got.value = await post('/member/redeem', { reward_id: r.id })
    ask.value = null
    await reload()
  }
  catch (e) {
    msg.value = (e as Error).message
  }
}
</script>

<template>
  <div
    v-if="w"
    class="pt-5"
  >
    <section
      class="tile mt-4 p-5"
      aria-label="Kartu member"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <TileAvatar
            :id="w.avatar"
            :size="38"
          />
          <div>
            <p class="font-display text-2xl font-extrabold leading-tight">
              {{ w.nickname }}
            </p>
            <p class="text-sm">
              {{ w.name }}
            </p>
          </div>
        </div>
        <span
          class="rounded-full px-3 py-1 text-sm font-bold"
          :class="TIER_BG[w.tier.key]"
        >{{ w.tier.name }}</span>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-4">
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div
          class="size-32 shrink-0 rounded-lg bg-white p-1"
          role="img"
          :aria-label="`QR kode member ${w.member_code}`"
          v-html="qr"
        />
        <div class="min-w-0 flex-1 basis-40">
          <p class="text-sm">
            Kode member
          </p>
          <p class="num font-display text-2xl font-extrabold tracking-[0.12em] break-all sm:text-3xl">
            {{ w.member_code }}
          </p>
          <p class="mt-1 text-xs">
            Tunjukkan ke kasir untuk bayar dengan deposit, kumpulkan poin, atau tukar hadiah.
          </p>
        </div>
      </div>
    </section>

    <div class="mt-7 grid grid-cols-2 gap-2">
      <div class="col-span-2 panel p-3">
        <p class="text-xs text-tile/80">
          Saldo deposit
        </p>
        <p class="num mt-1 font-display text-2xl font-extrabold">
          {{ rupiah(w.balance) }}
        </p>
      </div>
      <div class="panel p-3">
        <p class="text-xs text-tile/80">
          Jam main
        </p>
        <p class="num mt-1 font-display text-lg font-extrabold">
          {{ durasi(w.hours) }}
        </p>
      </div>
      <div class="panel p-3">
        <p class="text-xs text-tile/80">
          Poin
        </p>
        <p class="num mt-1 font-display text-lg font-extrabold text-gold">
          {{ fmtPoin(w.points) }}
        </p>
      </div>
    </div>

    <section
      v-if="got || w.vouchers.some(v => v.usable)"
      class="mt-6"
    >
      <h2 class="mb-2 flex items-center gap-2 text-xl font-bold">
        <UIcon name="i-lucide-ticket" /> Voucher kamu
      </h2>
      <p
        v-if="got"
        role="status"
        class="mb-2 rounded-xl bg-gold px-3 py-2 text-sm font-semibold text-ink"
      >
        {{ got.kind === 'jam' ? `${got.name} masuk ke saldo jam main.` : `Voucher ${got.name} siap. Tunjukkan kode ${got.code} ke kasir.` }}
      </p>
      <ul class="space-y-2">
        <li
          v-for="v in w.vouchers.filter(x => x.usable)"
          :key="v.id"
          class="flex items-center gap-3 rounded-xl bg-tile p-3 text-ink"
        >
          <span class="flex-1"><b class="block">{{ v.name }}</b><span
            v-if="v.expires_at"
            class="text-xs"
          >Berlaku sampai {{ tanggal(v.expires_at) }}</span></span>
          <b class="num font-display text-xl tracking-widest">{{ v.code }}</b>
        </li>
      </ul>
    </section>

    <section class="mt-4 panel p-4">
      <p class="text-sm">
        Belanja terakhir <b class="num">{{ rupiah(w.tier.spend) }}</b>
      </p>
      <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--tema-soft)] ring-1 ring-inset ring-[var(--tema-line)]">
        <div
          class="h-full rounded-full bg-[var(--tema)]"
          :style="{ width: `${goal ? Math.min(100, (w.tier.spend / goal) * 100) : 100}%` }"
        />
      </div>
      <p class="mt-2 text-sm">
        {{ w.tier.next ? `Belanja ${rupiah(w.tier.next.need)} lagi untuk naik ke ${w.tier.next.name}, diskon ${w.tier.next.disc}% sewa meja dan minuman.` : `Kamu di tier tertinggi. Diskon ${w.tier.disc}% sewa meja dan minuman.` }}
      </p>
    </section>

    <section class="mt-7">
      <h2 class="mb-2 text-xl font-bold">
        Tukar poin
      </h2>
      <ul class="space-y-2">
        <li
          v-for="r in w.rewards"
          :key="r.id"
          class="flex items-center gap-3 rounded-xl p-3"
          :class="w.points >= r.points ? 'bg-tile text-ink' : 'bg-felt-deep'"
        >
          <UIcon
            name="i-lucide-gift"
            :class="w.points >= r.points ? 'text-red-dot' : 'text-tile/60'"
          />
          <span class="flex-1">{{ r.name }}</span>
          <UButton
            v-if="w.points >= r.points"
            size="sm"
            @click="ask = r"
          >
            Tukar {{ r.points }}
          </UButton>
          <b
            v-else
            class="num text-sm"
          >kurang {{ r.points - w.points }} poin</b>
        </li>
      </ul>
      <div
        v-if="ask"
        class="mt-3 rounded-2xl bg-tile p-4 text-ink"
        role="dialog"
        aria-label="Konfirmasi tukar poin"
      >
        <p class="font-semibold">
          Tukar {{ ask.points }} poin dengan {{ ask.name }}?
        </p>
        <p class="text-sm">
          {{ ask.kind === 'jam' ? 'Jam main langsung masuk ke saldo jam kamu.' : 'Kamu dapat kode voucher, berlaku 30 hari. Tunjukkan ke kasir saat bayar.' }}
        </p>
        <div class="mt-3 flex gap-2">
          <UButton
            class="flex-1"
            @click="redeem(ask)"
          >
            Tukar
          </UButton>
          <UButton
            color="neutral"
            variant="soft"
            @click="ask = null"
          >
            Batal
          </UButton>
        </div>
      </div>
      <p
        v-if="msg"
        role="alert"
        class="mt-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
      >
        {{ msg }}
      </p>
      <p class="mt-2 text-xs text-tile/75">
        Poin dari belanja (1 poin tiap {{ rupiah(w.rules.points_per_rp) }}), datang ke venue (+{{ w.rules.points_visit }}), dan jam main (+{{ w.rules.points_per_hour }} per jam). Tidak pernah dari skor atau kemenangan.
      </p>
    </section>

    <section class="mt-7">
      <h2 class="mb-2 text-xl font-bold">
        Riwayat
      </h2>
      <div
        class="no-bar grid grid-cols-3 gap-1 rounded-full bg-[var(--tema-soft)] p-1"
        role="tablist"
        aria-label="Riwayat"
      >
        <button
          v-for="[k, l] in TABS"
          :key="k"
          type="button"
          role="tab"
          :aria-selected="tab === k"
          class="min-h-10 rounded-full px-2 text-sm font-bold"
          :class="tab === k ? 'bg-[var(--tema)] text-white shadow' : 'text-ink'"
          @click="tab = k"
        >
          {{ l }}
        </button>
      </div>
      <p class="mt-2 text-xs text-tile/75">
        {{ TAB_NOTE[tab] }}
      </p>
      <ul class="mt-1 divide-y divide-tile/15">
        <li
          v-for="x in moves"
          :key="x.id"
          class="flex items-center justify-between gap-3 py-2.5 text-sm"
        >
          <span class="min-w-0">{{ moveLabel(x) }}<br><span class="text-tile/70">{{ tanggal(x.occurred_at) }}</span></span>
          <b
            class="num shrink-0 whitespace-nowrap"
            :class="valueOf(x) > 0 ? 'text-jade' : valueOf(x) < 0 ? 'text-red-dot' : ''"
          >{{ moveValue(x) }}</b>
        </li>
        <li
          v-if="!moves.length"
          class="py-2.5 text-sm text-tile/75"
        >
          Belum ada.
        </li>
      </ul>
      <p
        v-if="tab === 'deposit'"
        class="mt-3 text-xs text-tile/75"
      >
        Deposit hanya untuk membayar di Huhu Haha, tidak bisa dipindah ke member lain. Isi maksimal saldo {{ rupiah(w.rules.deposit_max) }}. Bonus {{ w.rules.bonus_pct }}% untuk isi {{ rupiah(w.rules.bonus_from) }} ke atas.
      </p>
    </section>

    <section
      v-if="w.packs.length"
      class="mt-7"
    >
      <h2 class="mb-2 flex items-center gap-2 text-xl font-bold">
        <UIcon name="i-lucide-clock" /> Paket jam main
      </h2>
      <ul class="grid grid-cols-2 gap-2">
        <li
          v-for="p in w.packs"
          :key="p.id"
          class="panel p-3"
        >
          <b class="block">{{ p.name }}</b><span class="num text-lg font-extrabold">{{ rupiah(p.price) }}</span><span
            v-if="p.bonus_points > 0"
            class="block text-xs text-gold"
          >bonus {{ p.bonus_points }} poin</span>
        </li>
      </ul>
      <p class="mt-2 text-xs text-tile/75">
        Beli di kasir. Jam main dipakai untuk bayar sewa meja.
      </p>
    </section>
  </div>
</template>
