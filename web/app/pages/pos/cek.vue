<script setup lang="ts">
import { jam, rupiah, tanggal } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface Money {
  discounts: { id: number, bill_id: number, label: string | null, amount: number, base: number, approved_name: string | null }[]
  voids: { id: number, total: number, void_reason: string | null, place: string | null }[]
  refunds: { id: number, amount: number, nickname: string, business_day: string }[]
  reduced: { id: number, detail: string, staff_name: string | null, occurred_at: string }[]
  cash_diff: { day: string, diff: number, note: string }[]
  shift_diff: { id: number, name: string, diff: number, note: string, closed_at: string }[]
  stock: { name: string, stock: number }[]
  dp: { id: number, name: string, dp_amount: number, start_at: string }[]
  stale_bills: { id: number, total: number, place: string | null, opened_at: string }[]
  rule: { pct: number }
}
interface Pattern { member_id: number, nickname: string, hands: number, wins: number, rate: number, partners: string[], decision: string }
interface GameChecks {
  rows: Pattern[]
  pending: unknown[]
  rule: { min_hands: number, win_pct: number }
  excluded: { member_id: number, season: string, nickname: string, reason: string, staff_name: string | null }[]
}

const { staffStatus } = useSession()
const { post } = useApi()
const tab = ref<'uang' | 'main'>('uang')
const days = ref(7)
const moneyPath = computed(() => `/pos/checks/money?days=${days.value}`)
const { data: m } = usePoll<Money>(moneyPath, 30000)
const { data: g, reload } = usePoll<GameChecks>('/pos/checks/game', 30000)
const err = ref('')
const decide = ref<{ r: Pattern, decision: 'abaikan' | 'keluarkan' } | null>(null)
const reason = ref('')

const nMoney = computed(() => {
  const x = m.value
  return x ? x.discounts.length + x.voids.length + x.refunds.length + x.reduced.length + x.cash_diff.length + x.shift_diff.length + x.dp.length + x.stale_bills.length : 0
})
const nGame = computed(() => (g.value ? g.value.rows.filter(r => r.decision === 'baru').length + g.value.pending.length : 0))
const tabs = computed(() => [
  ['uang', `Uang & operasional${nMoney.value ? ` (${nMoney.value})` : ''}`],
  ['main', `Pola main${nGame.value ? ` (${nGame.value})` : ''}`],
] as const)

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
    await reload()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const restore = (x: { member_id: number, season: string }) => act(() => post('/pos/checks/exclusion/remove', { member_id: x.member_id, season: x.season }))
function openDecide(r: Pattern, decision: 'abaikan' | 'keluarkan'): void {
  reason.value = ''
  decide.value = { r, decision }
}
async function saveDecision(): Promise<void> {
  const d = decide.value!
  await act(() => post('/pos/checks/pattern', { member_id: d.r.member_id, decision: d.decision, reason: reason.value }))
  if (!err.value) {
    decide.value = null
  }
}
</script>

<template>
  <div>
    <KitTitle sub="Hal yang tidak salah secara sistem tapi layak dilihat pemilik. Tidak ada yang otomatis dihukum.">
      Perlu dicek
    </KitTitle>
    <KitErr :msg="err" />
    <KitTabs
      v-model="tab"
      :items="tabs"
    />

    <KitSkel
      v-if="(tab === 'uang' && !m) || (tab === 'main' && !g)"
      kind="page"
    />
    <template v-if="tab === 'uang' && m">
      <div class="flex gap-1 mb-4">
        <button
          v-for="[k, l] in ([[1, 'Hari ini'], [7, '7 hari'], [30, '30 hari']] as const)"
          :key="k"
          class="btn py-1.5 text-sm"
          :class="days === k ? 'btn-main' : 'btn-soft'"
          @click="days = k"
        >
          {{ l }}
        </button>
      </div>
      <KitEmpty v-if="!nMoney && !m.stock.length">
        Tidak ada yang perlu dicek di periode ini.
      </KitEmpty>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <KitPanel
          v-if="m.discounts.length"
          :title="`Diskon ${m.rule.pct}% ke atas`"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="d in m.discounts"
              :key="d.id"
              class="py-1.5 flex justify-between gap-2"
            >
              <span><NuxtLink
                class="underline"
                :to="`/pos/tagihan/${d.bill_id}`"
              >#{{ d.bill_id }}</NuxtLink> {{ d.label }}, disetujui {{ d.approved_name || '-' }}</span>
              <span class="num">{{ rupiah(d.amount) }} ({{ Math.round(d.amount / (d.base || 1) * 100) }}%)</span>
            </li>
          </ul>
        </KitPanel>
        <KitPanel
          v-if="m.voids.length"
          title="Tagihan dibatalkan"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="v in m.voids"
              :key="v.id"
              class="py-1.5 flex justify-between gap-2"
            >
              <span><NuxtLink
                class="underline"
                :to="`/pos/tagihan/${v.id}`"
              >#{{ v.id }}</NuxtLink> {{ v.place }}: {{ v.void_reason }}</span>
              <span class="num">{{ rupiah(v.total) }}</span>
            </li>
          </ul>
        </KitPanel>
        <KitPanel
          v-if="m.reduced.length"
          title="Item sudah diantar lalu dikurangi"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="r in m.reduced"
              :key="r.id"
              class="py-1.5"
            >
              {{ r.detail }}, {{ r.staff_name }} {{ tanggal(r.occurred_at) }} {{ jam(r.occurred_at) }}
            </li>
          </ul>
        </KitPanel>
        <KitPanel
          v-if="m.refunds.length"
          title="Deposit dikembalikan"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="r in m.refunds"
              :key="r.id"
              class="py-1.5 flex justify-between"
            >
              <span>{{ r.nickname }}, {{ r.business_day }}</span><span class="num">{{ rupiah(-r.amount) }}</span>
            </li>
          </ul>
        </KitPanel>
        <KitPanel
          v-if="m.cash_diff.length || m.shift_diff.length"
          title="Selisih uang laci"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="s in m.shift_diff"
              :key="`s${s.id}`"
              class="py-1.5 flex justify-between gap-2"
            >
              <span>Shift {{ s.name }}, {{ tanggal(s.closed_at) }}{{ s.note ? `: ${s.note}` : '' }}</span>
              <b
                class="num"
                :class="{ 'text-red-dot': s.diff < 0 }"
              >{{ rupiah(s.diff) }}</b>
            </li>
            <li
              v-for="s in m.cash_diff"
              :key="s.day"
              class="py-1.5 flex justify-between gap-2"
            >
              <span>Tutup kasir {{ s.day }}{{ s.note ? `: ${s.note}` : '' }}</span>
              <b
                class="num"
                :class="{ 'text-red-dot': s.diff < 0 }"
              >{{ rupiah(s.diff) }}</b>
            </li>
          </ul>
        </KitPanel>
        <KitPanel
          v-if="m.dp.length"
          title="DP reservasi lewat jam, belum diurus"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="r in m.dp"
              :key="r.id"
              class="py-1.5 flex justify-between"
            >
              <span>{{ r.name }}, {{ tanggal(r.start_at) }} {{ jam(r.start_at) }}</span><span class="num">{{ rupiah(r.dp_amount) }}</span>
            </li>
          </ul>
          <NuxtLink
            to="/pos/reservasi"
            class="btn btn-sm btn-line mt-2"
          >
            Ke reservasi
          </NuxtLink>
        </KitPanel>
        <KitPanel
          v-if="m.stale_bills.length"
          title="Tagihan terbuka lebih dari sehari"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="b in m.stale_bills"
              :key="b.id"
              class="py-1.5 flex justify-between"
            >
              <NuxtLink
                class="underline"
                :to="`/pos/tagihan/${b.id}`"
              >
                {{ b.place || `#${b.id}` }}, dibuka {{ tanggal(b.opened_at) }}
              </NuxtLink>
              <span class="num">{{ rupiah(b.total) }}</span>
            </li>
          </ul>
        </KitPanel>
        <KitPanel
          v-if="m.stock.length"
          title="Stok menipis"
        >
          <ul class="text-sm divide-y divide-pos">
            <li
              v-for="s in m.stock"
              :key="s.name"
              class="py-1.5 flex justify-between"
            >
              <span>{{ s.name }}</span><b class="num text-red-dot">{{ s.stock }}</b>
            </li>
          </ul>
          <NuxtLink
            v-if="!featureList(staffStatus?.features_off).includes('menu')"
            to="/pos/menu"
            class="btn btn-sm btn-line mt-2"
          >
            Catat pembelian
          </NuxtLink>
        </KitPanel>
      </div>
    </template>

    <div
      v-if="tab === 'main' && g"
      class="space-y-4"
    >
      <KitPanel title="Pola menang yang tidak biasa">
        <p class="text-sm text-ink/70 mb-3">
          Member dengan minimal {{ g.rule.min_hands }} hand dalam 30 hari dan tingkat menang {{ g.rule.win_pct }}% ke atas. Bisa jadi memang jago, bisa jadi bermain sepakat dengan teman yang sama. Lihat siapa lawan yang paling sering, lalu putuskan.
        </p>
        <p
          v-if="!g.rows.length"
          class="text-sm"
        >
          Tidak ada pola yang perlu dicek.
        </p>
        <ul class="divide-y divide-pos">
          <li
            v-for="r in g.rows"
            :key="r.member_id"
            class="py-3 flex flex-wrap gap-3 items-center"
          >
            <div class="flex-1 min-w-48">
              <p class="font-bold">
                {{ r.nickname }}
                <KitPill :tone="r.decision === 'baru' ? 'gold' : r.decision === 'keluarkan' ? 'red' : 'soft'">
                  {{ r.decision === 'baru' ? 'belum dicek' : r.decision === 'keluarkan' ? 'dikeluarkan musim ini' : 'diabaikan' }}
                </KitPill>
              </p>
              <p class="text-sm text-ink/70">
                {{ r.wins }} menang dari {{ r.hands }} hand ({{ r.rate }}%). Paling sering semeja dengan {{ (r.partners ?? []).join(', ') }}.
              </p>
            </div>
            <template v-if="r.decision === 'baru'">
              <button
                class="btn btn-soft py-1.5"
                @click="openDecide(r, 'abaikan')"
              >
                Wajar, abaikan
              </button>
              <button
                class="btn btn-red py-1.5"
                @click="openDecide(r, 'keluarkan')"
              >
                Keluarkan dari peringkat
              </button>
            </template>
          </li>
        </ul>
      </KitPanel>
      <KitPanel
        v-if="g.pending.length"
        title="Hand besar menunggu persetujuan"
      >
        <p class="text-sm">
          {{ g.pending.length }} hand. <NuxtLink
            to="/pos/game"
            class="underline"
          >
            Buka Game &amp; skor
          </NuxtLink>, tab Perlu disetujui.
        </p>
      </KitPanel>
      <KitPanel
        v-if="g.excluded.length"
        title="Dikeluarkan dari peringkat"
      >
        <ul class="divide-y divide-pos text-sm">
          <li
            v-for="x in g.excluded"
            :key="`${x.member_id}-${x.season}`"
            class="py-2 flex justify-between gap-3"
          >
            <span><b>{{ x.nickname }}</b>, musim {{ x.season }}: {{ x.reason }} ({{ x.staff_name }})</span>
            <button
              class="btn btn-xs btn-danger"
              @click="restore(x)"
            >
              Kembalikan
            </button>
          </li>
        </ul>
      </KitPanel>
    </div>

    <KitModal
      v-if="decide"
      :title="decide.decision === 'keluarkan' ? `Keluarkan ${decide.r.nickname}?` : `Abaikan pola ${decide.r.nickname}?`"
      @close="decide = null"
    >
      <p class="text-sm mb-2">
        {{ decide.decision === 'keluarkan' ? 'Skor tetap tersimpan, tapi tidak tampil di peringkat dan tidak bisa juara musim ini. Bisa dikembalikan kapan saja.' : 'Pola ini tidak muncul lagi sampai 30 hari ke depan.' }}
      </p>
      <input
        v-model="reason"
        aria-label="Alasan"
        class="field"
        placeholder="Catatan, misalnya sudah dicek langsung di meja"
      >
      <button
        class="btn w-full mt-3"
        :class="decide.decision === 'keluarkan' ? 'btn-red' : 'btn-main'"
        @click="saveDecision"
      >
        Simpan keputusan
      </button>
    </KitModal>
  </div>
</template>
