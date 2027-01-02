<script setup lang="ts">
import { jam, rupiah, todayKey } from '~/utils/format'
import type { VendorRecap, VendorState } from '~/utils/vendor'
import { dayText, orderPlace, recapMessage, VENDOR_STATE, VENDOR_TONE, waLink, waNumber } from '~/utils/vendor'

/** Rekap harian per tetangga: untuk dikirim lewat WA, dan untuk melihat mana yang belum diproses. */
interface Row { id: number, bill_id: number, name: string, options: string | null, note: string | null, qty: number, price: number, partner_id: number, partner_name: string, added_at: string, bill_status: string, order_no: number | null, place: string | null, state: VendorState, reason: string | null, voided_by: string | null }

const { staffStatus } = useSession()
const { name: venue } = useVenue()
const today = computed(() => staffStatus.value?.today || todayKey())
const { rows, meta, page, filters, error, loading, reload } = useList<Row>('/pos/vendor/orders', { day: '', partner: '', state: '' })
const day = computed(() => filters.day || today.value)
const { data: recap, error: recapError, reload: reloadRecap } = usePoll<{ day: string, partners: VendorRecap[] }>(() => `/pos/vendor/recap?day=${day.value}`, 30000)
const active = computed(() => (recap.value?.partners ?? []).filter(p => Object.values(p.counts).some(n => n > 0)))
const remove = ref<Row | null>(null)
const STATES = Object.keys(VENDOR_STATE) as VendorState[]
const list = useTemplateRef<HTMLElement>('list')

function show(partner: number, state: VendorState): void {
  filters.partner = String(partner)
  filters.state = state
  list.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const refresh = (): Promise<unknown> => Promise.all([reload(), reloadRecap()])
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <KitField label="Tanggal">
        <input
          :value="day"
          type="date"
          class="field"
          :max="today"
          @change="filters.day = ($event.target as HTMLInputElement).value"
        >
      </KitField>
      <p class="pb-2.5 text-sm text-ink/70">
        {{ dayText(day) }}
      </p>
    </div>
    <KitErr :msg="error || recapError?.message" />
    <KitSkel
      v-if="!recap && !recapError"
      kind="cards"
      :count="2"
    />
    <KitEmpty v-if="recap && !active.length">
      Belum ada pesanan tetangga di hari ini.
    </KitEmpty>
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section
        v-for="p in active"
        :key="p.id"
        class="flex flex-col rounded-2xl bg-white p-4"
      >
        <h2 class="text-xl font-bold">
          {{ p.name }}
        </h2>
        <div class="mt-2 flex flex-wrap gap-2">
          <button
            v-for="s in STATES.filter(x => p.counts[x])"
            :key="s"
            type="button"
            class="min-h-9"
            @click="show(p.id, s)"
          >
            <KitPill :tone="VENDOR_TONE[s]">
              {{ VENDOR_STATE[s] }} {{ p.counts[s] }}
            </KitPill>
          </button>
        </div>
        <ul class="mt-2 flex-1 text-sm">
          <li
            v-for="(i, k) in p.items"
            :key="k"
            class="flex justify-between gap-3 border-t border-pos py-1.5 first:border-0"
          >
            <span class="min-w-0"><b class="num">{{ i.qty }}x</b> {{ i.name }}{{ i.options ? ` (${i.options})` : '' }}</span>
            <span class="num shrink-0">{{ rupiah(i.total) }}</span>
          </li>
        </ul>
        <div class="mt-2 border-t border-pos pt-2 text-sm">
          <KitRow
            k="Total penjualan"
            :v="rupiah(p.gross)"
          />
          <KitRow
            :k="`Komisi kita ${p.commission_pct}%`"
            :v="`-${rupiah(p.commission)}`"
          />
          <KitRow
            :k="`Bagian ${p.name}`"
            :v="rupiah(p.payable)"
            strong
          />
          <p
            v-if="p.unpaid"
            class="text-ink/70"
          >
            {{ rupiah(p.unpaid) }} di antaranya belum dibayar tamu.
          </p>
        </div>
        <a
          v-if="p.gross > 0 && waNumber(p.phone)"
          class="btn btn-main mt-3"
          target="_blank"
          rel="noreferrer"
          :href="waLink(p.phone, recapMessage(venue, day, p))"
        >
          <UIcon
            name="i-lucide-send"
            class="size-4 shrink-0"
          /> Kirim rekap WA
        </a>
        <p
          v-else-if="p.gross > 0"
          class="mt-3 rounded-xl bg-gold/30 p-3 text-sm"
        >
          Nomor WA {{ p.name }} belum diisi.<PosVendorPhone :id="p.id" />
        </p>
      </section>
    </div>

    <div
      ref="list"
      class="mt-6 scroll-mt-20"
    >
      <h2 class="mb-2 text-xl font-bold">
        Semua pesanan tetangga
      </h2>
      <div class="mb-3 grid grid-cols-2 gap-2 sm:max-w-lg">
        <select
          v-model="filters.partner"
          class="field"
          aria-label="Saring tetangga"
        >
          <option value="">
            Semua tetangga
          </option>
          <option
            v-for="p in recap?.partners ?? []"
            :key="p.id"
            :value="String(p.id)"
          >
            {{ p.name }}
          </option>
        </select>
        <select
          v-model="filters.state"
          class="field"
          aria-label="Saring keadaan"
        >
          <option value="">
            Semua keadaan
          </option>
          <option
            v-for="s in STATES"
            :key="s"
            :value="s"
          >
            {{ VENDOR_STATE[s] }}
          </option>
        </select>
      </div>
      <KitEmpty v-if="rows && !rows.length">
        Tidak ada pesanan dengan saringan ini.
      </KitEmpty>
      <ul
        v-if="rows?.length"
        class="divide-y divide-pos rounded-2xl bg-white"
        :class="loading ? 'opacity-60' : ''"
      >
        <li
          v-for="r in rows"
          :key="r.id"
          class="flex flex-wrap items-center gap-x-4 gap-y-2 p-4"
        >
          <div class="min-w-0 flex-1 basis-52">
            <p
              class="font-semibold"
              :class="r.state === 'dihapus' ? 'line-through opacity-60' : ''"
            >
              {{ r.qty }}x {{ r.name }}{{ r.options ? ` (${r.options})` : '' }}
            </p>
            <p class="text-sm text-ink/70">
              {{ r.partner_name }}, {{ orderPlace(r) }}, jam {{ jam(r.added_at) }}<template v-if="r.note && r.state !== 'dihapus'">
                , {{ r.note }}
              </template>
            </p>
            <p
              v-if="r.state === 'dihapus'"
              class="text-sm text-red-dot"
            >
              Dihapus{{ r.voided_by ? ` oleh ${r.voided_by}` : '' }}: {{ r.reason || 'tanpa alasan' }}
            </p>
          </div>
          <KitPill :tone="VENDOR_TONE[r.state]">
            {{ VENDOR_STATE[r.state] }}
          </KitPill>
          <span class="num">{{ rupiah(r.price * r.qty) }}</span>
          <button
            v-if="['belum', 'dikirim', 'diproses'].includes(r.state)"
            type="button"
            class="btn btn-sm btn-danger"
            @click="remove = r"
          >
            Hapus
          </button>
        </li>
      </ul>
      <KitPager
        v-model="page"
        :meta="meta"
        :busy="loading"
        unit="pesanan"
      />
    </div>
    <PosRemoveOrder
      v-if="remove"
      :items="[remove]"
      :paid="remove.bill_status === 'paid'"
      @close="remove = null"
      @done="refresh"
    />
  </div>
</template>
