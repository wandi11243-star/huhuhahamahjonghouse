<script setup lang="ts">
import { durasi, fmtPoin, jam, rupiah, tanggal } from '~/utils/format'
import { isPhoto } from '~/utils/photo'
import type { ReceiptRow } from '~/components/PosReceipt.vue'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Move { id: number, kind: string, amount: number, method: string | null, bill_id: number | null, note: string, occurred_at: string }
interface PointMove { id: number, kind: string, points: number, note: string, occurred_at: string }
interface HourMove { id: number, kind: string, minutes: number, note: string, occurred_at: string }
interface Voucher { id: number, code: string, name: string, status: string, created_at: string, expires_at: string | null }
interface BillRow { id: number, total: number, paid_at: string | null, status: string, place: string }
interface Pack { id: number, name: string, price: number, minutes: number, bonus_points: number }
interface Reward { id: number, name: string, points: number }
interface Detail {
  id: number
  name: string
  nickname: string
  phone: string
  member_code: string
  avatar: string
  blocked: boolean
  balance: number
  points: number
  hours: number
  tier: { key: string, name: string, spend: number, next: { name: string, need: number } | null }
  vouchers: { id: number }[]
  moves: Move[]
  point_moves: PointMove[]
  bills: BillRow[]
  tag: string | null
  hour_moves: HourMove[]
  all_vouchers: Voucher[]
  packs: Pack[]
  rules: { min: number, max: number, bonus_from: number, bonus_pct: number }
}

const route = useRoute()
const id = Number(route.params.id)
const { staff } = useSession()
const { get, post } = useApi()
const err = ref('')
const m = ref<Detail | null>(null)
const rewards = ref<Reward[]>([])
const tab = ref<'deposit' | 'jam' | 'poin' | 'voucher' | 'tagihan'>('deposit')
const { can, ownerCan } = useAccess()
const isOwner = computed(() => ownerCan('member'))
const money = computed(() => staff.value?.role !== 'floor')
const KIND: Record<string, string> = { topup: 'Isi deposit', bonus: 'Bonus', bayar: 'Bayar', refund: 'Pengembalian', batal: 'Batal tagihan' }

const top = reactive({ amount: 0, method: 'tunai' as 'tunai' | 'qris' | 'transfer' })
const pack = reactive({ id: 0, method: 'qris' as 'tunai' | 'qris' | 'transfer' })
const refund = reactive({ open: false, amount: 0, method: 'tunai' as 'tunai' | 'bank', reason: '' })
const voucher = reactive({ open: false, name: '', kind: 'potongan' as 'potongan' | 'jam', value: 0, minutes: 60, days: 30 })
const tagUrl = ref('')
const settings = ref<Record<string, string | number> | null>(null)
const receipt = ref<{ amount: number, bonus: number, balance: number, method: string, nickname: string, at: number } | null>(null)
const done = ref('')

async function load(): Promise<void> {
  m.value = await get<Detail>(`/pos/members/${id}`)
  if (!pack.id && m.value.packs[0]) {
    pack.id = m.value.packs[0].id
  }
}
onMounted(async () => {
  try {
    await load()
    rewards.value = await get<Reward[]>('/pos/rewards')
    settings.value = await get<Record<string, string | number>>('/pos/settings')
  }
  catch (e) {
    err.value = (e as Error).message
  }
})
async function act(fn: () => Promise<unknown>, ok: string): Promise<boolean> {
  try {
    await fn()
    done.value = ok
    await load()
    return true
  }
  catch (e) {
    done.value = ''
    err.value = (e as Error).message
    return false
  }
}

const bonus = computed(() => (m.value && top.amount >= m.value.rules.bonus_from ? Math.round((top.amount * m.value.rules.bonus_pct) / 100) : 0))
async function topup(): Promise<void> {
  const r = await post<{ amount: number, bonus: number, balance: number, method: string, nickname: string }>(`/pos/members/${id}/topup`, { amount: top.amount, method: top.method }).catch((e: Error) => {
    err.value = e.message
    return null
  })
  if (r) {
    done.value = `Deposit ${rupiah(r.amount)} masuk${r.bonus ? `, bonus ${rupiah(r.bonus)}` : ''}.`
    receipt.value = { ...r, at: Date.now() }
    top.amount = 0
    await load()
  }
}
const buyPack = () => act(() => post(`/pos/members/${id}/hours`, { pack_id: pack.id, method: pack.method }), 'Paket jam masuk ke saldo.')
async function redeem(r: Reward): Promise<void> {
  try {
    const x = await post<{ code?: string, name: string }>(`/pos/members/${id}/redeem`, { reward_id: r.id })
    done.value = x.code ? `Voucher ${x.code} dibuat untuk ${x.name}.` : `${x.name} masuk ke saldo jam.`
    await load()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
async function doRefund(): Promise<void> {
  if (await act(() => post(`/pos/members/${id}/refund`, { amount: refund.amount, method: refund.method, reason: refund.reason }), 'Dana dikembalikan.')) {
    Object.assign(refund, { open: false, amount: 0, reason: '' })
  }
}
async function giveVoucher(): Promise<void> {
  const body = voucher.kind === 'potongan' ? { name: voucher.name, kind: 'potongan', value: voucher.value, days: voucher.days } : { name: voucher.name, kind: 'jam', minutes: voucher.minutes, days: voucher.days }
  if (await act(() => post(`/pos/members/${id}/voucher`, body), 'Voucher diberikan.')) {
    Object.assign(voucher, { open: false, name: '' })
  }
}
function fixPoints(): void {
  const v = window.prompt('Koreksi poin, misalnya 20 atau -10')
  const note = v ? window.prompt('Alasan koreksi') : null
  if (v && note) {
    void act(() => post(`/pos/members/${id}/points`, { points: Number(v), note }), 'Poin dikoreksi.')
  }
}
function resetPin(): void {
  const pin = window.prompt(`PIN baru 6 angka untuk ${m.value?.nickname}. Cek identitas tamu dulu.`)
  if (pin) {
    void act(() => post(`/pos/members/${id}/pin`, { pin }), 'PIN diatur ulang.')
  }
}
async function showTag(): Promise<void> {
  const code = m.value?.tag ?? (await post<{ code: string }>(`/pos/members/${id}/tag`).catch((e: Error) => {
    err.value = e.message
    return null
  }))?.code
  if (code) {
    tagUrl.value = `${publicOrigin()}/k/${code}`
    await load()
  }
}
async function unlinkTag(): Promise<void> {
  if (window.confirm('Lepas gantungan NFC dari member ini?') && await act(() => post(`/pos/members/${id}/tag/remove`), 'Gantungan dilepas.')) {
    tagUrl.value = ''
  }
}
const canWriteNfc = computed(() => import.meta.client && 'NDEFReader' in window)
async function writeNfc(): Promise<void> {
  await act(async () => {
    const Reader = (window as unknown as { NDEFReader: new () => { write: (m: unknown) => Promise<void> } }).NDEFReader
    await new Reader().write({ records: [{ recordType: 'url', data: tagUrl.value }] })
  }, 'Gantungan ditulis.')
}
function block(): void {
  const blocked = !m.value?.blocked
  const reason = blocked ? window.prompt('Alasan blokir') : ''
  if (!blocked || reason) {
    void act(() => post(`/pos/members/${id}/block`, { blocked, reason }), blocked ? 'Member diblokir.' : 'Blokir dibuka.')
  }
}
const METHOD_LABEL: Record<string, string> = { qris: 'QRIS', transfer: 'Transfer', tunai: 'Tunai' }
const receiptRows = computed<ReceiptRow[]>(() => {
  const r = receipt.value
  if (!r) {
    return []
  }
  return [['Isi deposit', rupiah(r.amount)], ...(r.bonus ? [['Bonus', rupiah(r.bonus)] as ReceiptRow] : []), ['Dibayar', METHOD_LABEL[r.method] ?? 'Tunai'], '-', ['Saldo sekarang', rupiah(r.balance), true], ['Hanya untuk membayar di sini, tidak bisa dipindah atau ditukar uang.', '']]
})
const printReceipt = (): void => {
  setTimeout(() => window.print(), 50)
}
async function removePhoto(): Promise<void> {
  if (!window.confirm('Hapus foto profil member ini? Avatarnya kembali ke ubin.')) {
    return
  }
  err.value = ''
  try {
    await post(`/pos/members/${id}/photo/remove`)
    done.value = 'Foto profil dihapus.'
    await load()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const sign = (n: number): string => (n > 0 ? '+' : '') + n
/** Penghubung isian rupiah (angka atau kosong) ke angka biasa. */
const asNum = (v: number | ''): number => (v === '' ? 0 : v)
const asMoney = (v: number): number | '' => (v ? v : '')
</script>

<template>
  <div v-if="m">
    <KitTitle>
      <span class="flex items-center gap-3"><TileAvatar
        :id="m.avatar"
        :size="40"
      />{{ m.nickname }}</span>
      <template #sub>
        <span class="flex flex-wrap gap-1.5 items-center">
          <KitTierChip :tier="m.tier" />
          <span class="num">{{ m.member_code }}, {{ m.name }}, {{ m.phone }}</span>
          <KitPill
            v-if="m.blocked"
            tone="red"
          >diblokir</KitPill>
          <button
            v-if="isPhoto(m.avatar) && can('member', 2)"
            type="button"
            class="btn btn-xs btn-danger"
            @click="removePhoto"
          >Hapus foto</button>
        </span>
      </template>
      <template #right>
        <NuxtLink
          to="/pos/member"
          class="btn btn-soft"
        >
          <UIcon
            name="i-lucide-arrow-left"
            class="size-4"
          /> Semua member
        </NuxtLink>
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <KitErr
      :msg="done"
      ok
    />
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <KitStat
        tone="felt"
        label="Saldo deposit"
        :value="rupiah(m.balance)"
      />
      <KitStat
        label="Jam main"
        :value="durasi(m.hours)"
        :sub="`${m.vouchers.length} voucher aktif`"
      />
      <KitStat
        label="Poin loyalty"
        :value="fmtPoin(m.points)"
      />
      <KitStat
        :label="`Belanja ${settings?.tier_window_days || 90} hari`"
        :value="rupiah(m.tier.spend)"
        :sub="m.tier.next ? `Kurang ${rupiah(m.tier.next.need)} ke ${m.tier.next.name}` : 'Tier tertinggi'"
      />
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4 items-start">
      <div class="space-y-4">
        <section
          v-if="money"
          class="rounded-2xl bg-white p-4 space-y-2"
        >
          <h3 class="font-bold text-lg">
            Isi deposit
          </h3>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="v in [100000, 200000, 500000, 1000000]"
              :key="v"
              type="button"
              class="btn btn-soft py-1.5 text-sm num"
              @click="top.amount = v"
            >
              {{ rupiah(v) }}
            </button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <KitMoney
              :model-value="asMoney(top.amount)"
              label="Nominal isi deposit"
              @update:model-value="(v: number | '') => { top.amount = asNum(v) }"
            />
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="[k, t] in ([['tunai', 'Tunai'], ['qris', 'QRIS'], ['transfer', 'Transfer']] as const)"
                :key="k"
                type="button"
                class="btn"
                :class="top.method === k ? 'btn-main' : 'btn-soft'"
                @click="top.method = k"
              >
                {{ t }}
              </button>
            </div>
          </div>
          <p class="text-xs">
            Minimal {{ rupiah(m.rules.min) }}. Saldo maksimal {{ rupiah(m.rules.max) }}. Bonus {{ m.rules.bonus_pct }}% untuk isi {{ rupiah(m.rules.bonus_from) }} ke atas.<b v-if="bonus > 0"> Bonus kali ini {{ rupiah(bonus) }}.</b>
          </p>
          <button
            type="button"
            class="btn btn-main w-full"
            :disabled="!top.amount"
            @click="topup"
          >
            Terima {{ top.amount ? rupiah(top.amount) : '' }} dan isi deposit
          </button>
          <div
            v-if="receipt"
            class="flex items-start gap-3"
          >
            <PosReceipt
              :settings="settings"
              title="ISI DEPOSIT"
              :meta="[`${tanggal(receipt.at)} ${jam(receipt.at)}`, `Member ${receipt.nickname} (${m.member_code})`]"
              :rows="receiptRows"
            />
            <button
              type="button"
              class="btn btn-soft"
              @click="printReceipt"
            >
              <UIcon
                name="i-lucide-printer"
                class="size-4"
              /> Cetak
            </button>
          </div>
        </section>

        <section
          v-if="money && m.packs.length"
          class="rounded-2xl bg-white p-4 space-y-2"
        >
          <h3 class="font-bold text-lg">
            Jual paket jam main
          </h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              v-for="x in m.packs"
              :key="x.id"
              type="button"
              class="rounded-xl p-3 text-left border-2"
              :class="pack.id === x.id ? 'border-felt bg-tile-dim' : 'border-pos'"
              @click="pack.id = x.id"
            >
              <b class="block">{{ x.name }}</b><span class="num">{{ rupiah(x.price) }}</span>
              <span
                v-if="x.bonus_points > 0"
                class="text-xs text-bamboo block"
              >bonus {{ x.bonus_points }} poin</span>
            </button>
          </div>
          <div class="grid grid-cols-3 gap-1">
            <button
              v-for="[k, t] in ([['tunai', 'Tunai'], ['qris', 'QRIS'], ['transfer', 'Transfer']] as const)"
              :key="k"
              type="button"
              class="btn"
              :class="pack.method === k ? 'btn-main' : 'btn-soft'"
              @click="pack.method = k"
            >
              {{ t }}
            </button>
          </div>
          <button
            type="button"
            class="btn btn-main w-full"
            @click="buyPack"
          >
            Terima {{ rupiah(m.packs.find(x => x.id === pack.id)?.price ?? 0) }}
          </button>
          <p class="text-xs text-ink/60">
            Dicatat sebagai titipan. Jadi omzet saat jamnya dipakai untuk sewa meja.
          </p>
        </section>

        <section class="rounded-2xl bg-white p-4">
          <h3 class="font-bold text-lg">
            Tukar poin ({{ fmtPoin(m.points) }})
          </h3>
          <ul class="space-y-2 mt-2">
            <li
              v-for="r in rewards"
              :key="r.id"
              class="flex items-center gap-3"
            >
              <UIcon
                name="i-lucide-gift"
                class="size-[18px] text-red-dot"
              />
              <span class="flex-1 text-sm">{{ r.name }}</span>
              <button
                type="button"
                class="btn btn-soft py-1.5 text-sm"
                :disabled="m.points < r.points"
                @click="redeem(r)"
              >
                {{ r.points }} poin
              </button>
            </li>
          </ul>
          <p class="text-xs text-ink/60 mt-2">
            Hasilnya voucher dengan kode (berlaku 30 hari) atau menit jam main. Untuk langsung dipakai di tagihan, tukar dari halaman tagihan.
          </p>
        </section>

        <template v-if="isOwner">
          <button
            v-if="!voucher.open"
            type="button"
            class="btn btn-soft w-full"
            @click="voucher.open = true"
          >
            <UIcon
              name="i-lucide-ticket"
              class="size-4"
            /> Beri voucher khusus
          </button>
          <section
            v-else
            class="rounded-2xl bg-white p-4 space-y-2"
          >
            <h3 class="font-bold text-lg">
              Voucher khusus
            </h3>
            <KitField label="Nama">
              <input
                v-model="voucher.name"
                class="field"
                placeholder="Misalnya permintaan maaf meja 3"
              >
            </KitField>
            <div class="grid grid-cols-2 gap-1">
              <button
                v-for="[k, l] in ([['potongan', 'Potongan tagihan'], ['jam', 'Jam main gratis']] as const)"
                :key="k"
                type="button"
                class="btn"
                :class="voucher.kind === k ? 'btn-main' : 'btn-soft'"
                @click="voucher.kind = k"
              >
                {{ l }}
              </button>
            </div>
            <KitField
              v-if="voucher.kind === 'potongan'"
              label="Nilai potongan"
            >
              <KitMoney
                :model-value="asMoney(voucher.value)"
                label="Nilai"
                @update:model-value="(v: number | '') => { voucher.value = asNum(v) }"
              />
            </KitField>
            <KitField
              v-else
              label="Menit"
            >
              <input
                v-model.number="voucher.minutes"
                class="field num"
                inputmode="numeric"
              >
            </KitField>
            <button
              type="button"
              class="btn btn-main w-full"
              :disabled="voucher.name.length < 3"
              @click="giveVoucher"
            >
              Beri voucher
            </button>
            <p class="text-xs text-ink/60">
              Bukan uang dan tidak bisa dicairkan. Tercatat di log.
            </p>
          </section>
        </template>
      </div>

      <div class="space-y-4">
        <div class="flex flex-wrap gap-2">
          <NuxtLink
            v-if="can('game')"
            :to="{ path: '/pos/game', query: { tab: 'hand', member: m.id } }"
            class="btn btn-soft"
          >
            Riwayat hand
          </NuxtLink>
          <button
            v-if="isOwner"
            type="button"
            class="btn btn-soft"
            @click="refund.open = !refund.open"
          >
            Kembalikan dana
          </button>
          <button
            v-if="isOwner"
            type="button"
            class="btn btn-soft"
            @click="fixPoints"
          >
            Koreksi poin
          </button>
          <button
            v-if="money"
            type="button"
            class="btn btn-soft"
            @click="resetPin"
          >
            Atur ulang PIN
          </button>
          <button
            type="button"
            class="btn btn-soft"
            @click="showTag"
          >
            {{ m.tag ? 'Gantungan NFC' : 'Hubungkan gantungan NFC' }}
          </button>
          <button
            v-if="m.tag"
            type="button"
            class="btn btn-soft text-red-dot"
            @click="unlinkTag"
          >
            Lepas gantungan
          </button>
          <button
            v-if="isOwner"
            type="button"
            class="btn btn-soft text-red-dot"
            @click="block"
          >
            {{ m.blocked ? 'Buka blokir' : 'Blokir' }}
          </button>
        </div>
        <div
          v-if="tagUrl"
          class="text-sm"
        >
          <p>Tulis alamat ini ke tag NFC:</p>
          <p class="field num break-all select-all">
            {{ tagUrl }}
          </p>
          <button
            v-if="canWriteNfc"
            type="button"
            class="btn btn-main mt-2"
            @click="writeNfc"
          >
            Tempel gantungan untuk menulis
          </button>
        </div>
        <div
          v-if="refund.open"
          class="rounded-xl border-2 border-red-dot p-3 space-y-2"
        >
          <h3 class="font-bold">
            Kembalikan dana deposit
          </h3>
          <p class="text-xs">
            Hanya ke pemilik akun, dengan bukti identitas. Tercatat di log dan pembukuan.
          </p>
          <KitMoney
            :model-value="asMoney(refund.amount)"
            label="Nominal pengembalian"
            @update:model-value="(v: number | '') => { refund.amount = asNum(v) }"
          />
          <div class="grid grid-cols-2 gap-1">
            <button
              v-for="[k, t] in ([['tunai', 'Dari kas tunai'], ['bank', 'Transfer bank']] as const)"
              :key="k"
              type="button"
              class="btn"
              :class="refund.method === k ? 'btn-main' : 'btn-soft'"
              @click="refund.method = k"
            >
              {{ t }}
            </button>
          </div>
          <input
            v-model="refund.reason"
            aria-label="Alasan pengembalian"
            class="field"
            placeholder="Alasan"
          >
          <button
            type="button"
            class="btn btn-red w-full"
            :disabled="!refund.amount || refund.reason.length < 3"
            @click="doRefund"
          >
            Kembalikan dana
          </button>
        </div>

        <section class="bg-white rounded-2xl p-4">
          <KitTabs
            v-model="tab"
            :items="[['deposit', 'Deposit'], ['jam', 'Jam main'], ['poin', 'Poin'], ['voucher', 'Voucher'], ['tagihan', 'Tagihan']]"
          />
          <ul
            v-if="tab === 'deposit'"
            class="text-sm"
          >
            <li
              v-for="x in m.moves"
              :key="x.id"
              class="flex justify-between gap-2 py-1.5 border-t border-pos"
            >
              <span>{{ tanggal(x.occurred_at) }} {{ jam(x.occurred_at) }}, {{ KIND[x.kind] ?? x.kind }}{{ x.method ? ` ${x.method === 'qris' ? 'QRIS' : x.method}` : '' }}{{ x.bill_id ? ` #${x.bill_id}` : '' }}{{ x.note ? `, ${x.note}` : '' }}</span>
              <b class="num">{{ x.amount > 0 ? '+' : '' }}{{ rupiah(x.amount) }}</b>
            </li>
            <li v-if="!m.moves.length">
              Belum ada.
            </li>
          </ul>
          <ul
            v-if="tab === 'poin'"
            class="text-sm"
          >
            <li
              v-for="x in m.point_moves"
              :key="x.id"
              class="flex justify-between gap-2 py-1.5 border-t border-pos"
            >
              <span>{{ tanggal(x.occurred_at) }}, {{ x.note || x.kind }}</span><b class="num">{{ sign(x.points) }}</b>
            </li>
            <li v-if="!m.point_moves.length">
              Belum ada.
            </li>
          </ul>
          <ul
            v-if="tab === 'jam'"
            class="text-sm"
          >
            <li
              v-for="x in m.hour_moves"
              :key="x.id"
              class="flex justify-between gap-2 py-1.5 border-t border-pos"
            >
              <span>{{ tanggal(x.occurred_at) }} {{ jam(x.occurred_at) }}, {{ x.note || x.kind }}</span><b class="num">{{ x.minutes > 0 ? '+' : '-' }}{{ durasi(Math.abs(x.minutes)) }}</b>
            </li>
            <li v-if="!m.hour_moves.length">
              Belum ada.
            </li>
          </ul>
          <ul
            v-if="tab === 'voucher'"
            class="text-sm"
          >
            <li
              v-for="v in m.all_vouchers"
              :key="v.id"
              class="flex justify-between gap-2 py-1.5 border-t border-pos"
            >
              <span><b class="num tracking-wider">{{ v.code }}</b> {{ v.name }}<span class="block text-xs text-ink/60">{{ tanggal(v.created_at) }}{{ v.expires_at ? `, berlaku sampai ${tanggal(v.expires_at)}` : '' }}</span></span>
              <KitPill :tone="v.status === 'aktif' ? 'green' : 'soft'">
                {{ v.status }}
              </KitPill>
            </li>
            <li v-if="!m.all_vouchers.length">
              Belum ada.
            </li>
          </ul>
          <ul
            v-if="tab === 'tagihan'"
            class="text-sm"
          >
            <li
              v-for="x in m.bills"
              :key="x.id"
              class="flex justify-between gap-2 py-1.5 border-t border-pos"
            >
              <NuxtLink
                :to="`/pos/tagihan/${x.id}`"
                class="underline"
              >#{{ x.id }} {{ x.place }}{{ x.paid_at ? `, ${tanggal(x.paid_at)}` : '' }}</NuxtLink>
              <span class="num">{{ x.status === 'paid' ? rupiah(x.total) : x.status === 'void' ? 'Dibatalkan' : 'Belum dibayar' }}</span>
            </li>
            <li v-if="!m.bills.length">
              Belum ada.
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
  <KitSkel
    v-else
    kind="page"
  />
</template>
