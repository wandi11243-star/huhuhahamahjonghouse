<script setup lang="ts">
import { durasi, rupiah } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff' })

type Money = number | ''
type Flag = boolean | number
interface TType { id?: number, name: string, rate_weekday: Money, rate_weekend: Money, rate_holiday: Money, active: Flag }
interface Pkg { id?: number, name: string, minutes: number | string, price_weekday: Money, price_weekend: Money, price_holiday: Money, type_ids: number[], active: Flag }
interface Happy { id?: number, name: string, days: number[], start_min: number, end_min: number, rates: Record<string, Money>, active: Flag }
interface Holiday { day: string, name: string }
interface Disc { id?: number, name: string, pct: number | string, active: Flag }
interface Pack { id?: number, name: string, minutes: number, price: Money, bonus_points: number | string, active: Flag }
interface Pricing { types: (TType & { id: number })[], packages: Pkg[], happy: Happy[], holidays: Holiday[], discounts: Disc[], packs: Pack[], billing: Record<string, number | string> }
type Key = 'types' | 'packages' | 'happy' | 'holidays' | 'discounts' | 'packs'

const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fromTime = (v: string) => {
  const [h, m] = v.split(':').map(Number)
  return (h ?? 0) * 60 + (m || 0)
}
const digits = (e: Event) => (e.target as HTMLInputElement).value.replace(/\D/g, '')
const on = (x: Flag) => x !== 0 && x !== false

const { post } = useApi()
const { data, reload } = usePoll<Pricing>('/pos/pricing', 0)

/** Tiap bagian disunting lokal dan disimpan sendiri-sendiri, sama dengan versi lama. */
const rows = reactive({} as { types: TType[], packages: Pkg[], happy: Happy[], holidays: Holiday[], discounts: Disc[], packs: Pack[] })
const billing = reactive<Record<string, number | string>>({})
const status = reactive<Record<string, { err: string, ok: string }>>({})
watch(data, (d) => {
  if (!d) {
    return
  }
  for (const k of ['types', 'packages', 'happy', 'holidays', 'discounts', 'packs'] as Key[]) {
    (rows as Record<Key, unknown>)[k] = structuredClone(toRaw(d[k]))
  }
  rows.holidays = rows.holidays.map(h => ({ day: String(h.day).slice(0, 10), name: h.name ?? '' }))
  rows.happy = rows.happy.map(h => ({ ...h, rates: { ...(h.rates ?? {}) } }))
  Object.assign(billing, d.billing)
}, { immediate: true })

async function save(key: Key | 'billing'): Promise<void> {
  status[key] = { err: '', ok: '' }
  try {
    await post('/pos/pricing', { [key]: key === 'billing' ? { ...billing } : rows[key] })
    status[key] = { err: '', ok: 'Tersimpan.' }
    await reload()
  }
  catch (e) {
    status[key] = { err: (e as Error).message, ok: '' }
  }
}

const BILLING = [
  ['min_rent_min', 'Minimal sewa (menit)', 'Isi 60: main 40 menit tetap dihitung 1 jam'],
  ['bill_block', 'Pembulatan (menit)', `Isi 1: dihitung per menit, 1j 29m tetap 1j 29m. Isi 15: 1j 7m jadi ${durasi(75)}`],
  ['grace_min', 'Toleransi (menit)', 'Isi 0 supaya tiap menit lewat ikut ditagih'],
  ['alarm_min', 'Alarm sebelum habis (menit)', 'Kartu meja berubah kuning dan berbunyi'],
  ['kasir_discount_pct', 'Diskon tanpa supervisor (%)', 'Lebih dari ini perlu PIN supervisor'],
  ['max_discount_pct', 'Diskon maksimal kasir (%)', 'Di atas ini hanya pemilik'],
] as const

function toggle<T>(list: T[], x: T): T[] {
  return list.includes(x) ? list.filter(v => v !== x) : [...list, x]
}
</script>

<template>
  <div v-if="data && rows.types">
    <KitTitle sub="Harga dikunci saat meja dibuka. Perubahan di sini berlaku untuk meja yang dibuka sesudahnya.">
      Harga &amp; paket
    </KitTitle>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <KitPanel
        title="Jenis meja dan tarif per jam"
        class="flex flex-col"
      >
        <template #right>
          <button
            class="btn btn-soft py-1.5 text-sm"
            @click="rows.types.push({ name: '', rate_weekday: '', rate_weekend: '', rate_holiday: '', active: 1 })"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> Jenis
          </button>
        </template>
        <p class="text-sm text-ink/70 mb-3">
          Tarif sewa per jam untuk tiap jenis meja.
        </p>
        <KitErr :msg="status.types?.err" />
        <KitErr
          :msg="status.types?.ok"
          ok
        />
        <div class="space-y-3">
          <div
            v-for="(t, i) in rows.types"
            :key="i"
            class="rounded-xl border-2 border-pos p-3"
            :class="{ 'opacity-50': !on(t.active) }"
          >
            <div class="flex gap-3 items-center">
              <input
                v-model="t.name"
                aria-label="Nama jenis"
                class="field flex-1 font-bold"
                placeholder="Misalnya VIP"
              >
              <label class="text-sm flex items-center gap-1.5 whitespace-nowrap"><input
                v-model="t.active"
                type="checkbox"
              > Aktif</label>
            </div>
            <div class="grid grid-cols-3 gap-2 mt-2">
              <KitField label="Sen-Jum">
                <KitMoney
                  v-model="t.rate_weekday"
                  label="Tarif hari kerja"
                  class="max-sm:px-2"
                />
              </KitField>
              <KitField label="Sab-Min">
                <KitMoney
                  v-model="t.rate_weekend"
                  label="Tarif akhir pekan"
                  class="max-sm:px-2"
                />
              </KitField>
              <KitField label="Libur">
                <KitMoney
                  v-model="t.rate_holiday"
                  label="Tarif hari libur"
                  class="max-sm:px-2"
                />
              </KitField>
            </div>
          </div>
        </div>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('types')"
          >
            Simpan jenis meja
          </button>
        </div>
      </KitPanel>

      <KitPanel
        title="Aturan hitung sewa"
        class="flex flex-col"
      >
        <p class="text-sm text-ink/70 mb-3">
          Berlaku untuk semua jenis meja.
        </p>
        <KitErr :msg="status.billing?.err" />
        <KitErr
          :msg="status.billing?.ok"
          ok
        />
        <div class="field-rows grid grid-cols-2 gap-x-3 gap-y-2">
          <KitField
            v-for="[k, label, hint] in BILLING"
            :key="k"
            :label="label"
            :hint="hint"
          >
            <input
              :value="billing[k]"
              class="field num"
              inputmode="numeric"
              @input="billing[k] = digits($event)"
            >
          </KitField>
        </div>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('billing')"
          >
            Simpan aturan
          </button>
        </div>
      </KitPanel>

      <KitPanel
        title="Paket meja"
        class="flex flex-col"
      >
        <template #right>
          <button
            class="btn btn-soft py-1.5 text-sm"
            @click="rows.packages.push({ name: '', minutes: 180, price_weekday: '', price_weekend: '', price_holiday: '', type_ids: [], active: 1 })"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> Paket
          </button>
        </template>
        <p class="text-sm text-ink/70 mb-3">
          Harga tetap untuk durasi tertentu, misalnya 3 jam lebih murah dari hitungan per jam. Kalau lewat, sisanya dihitung per jam.
        </p>
        <KitErr :msg="status.packages?.err" />
        <KitErr
          :msg="status.packages?.ok"
          ok
        />
        <div class="space-y-3">
          <div
            v-for="(p, i) in rows.packages"
            :key="i"
            class="rounded-xl border-2 border-pos p-3 space-y-2"
            :class="{ 'opacity-50': !on(p.active) }"
          >
            <div class="flex gap-3 items-center">
              <input
                v-model="p.name"
                aria-label="Nama paket"
                class="field flex-1 font-bold"
                placeholder="Paket 3 jam"
              >
              <label class="text-sm flex items-center gap-1.5 whitespace-nowrap"><input
                v-model="p.active"
                type="checkbox"
              > Aktif</label>
            </div>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <KitField label="Menit">
                <input
                  :value="p.minutes"
                  class="field num"
                  inputmode="numeric"
                  @input="p.minutes = digits($event)"
                >
              </KitField>
              <KitField label="Sen-Jum">
                <KitMoney
                  v-model="p.price_weekday"
                  label="Harga hari kerja"
                />
              </KitField>
              <KitField label="Sab-Min">
                <KitMoney
                  v-model="p.price_weekend"
                  label="Harga akhir pekan"
                />
              </KitField>
              <KitField label="Libur">
                <KitMoney
                  v-model="p.price_holiday"
                  label="Harga hari libur"
                />
              </KitField>
            </div>
            <KitField label="Berlaku untuk meja">
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="t in data.types"
                  :key="t.id"
                  type="button"
                  class="rounded-full px-3 py-1 text-sm font-semibold border-2"
                  :class="p.type_ids.includes(t.id) ? 'border-felt bg-felt text-tile' : 'border-pos'"
                  @click="p.type_ids = toggle(p.type_ids, t.id)"
                >
                  {{ t.name }}
                </button>
              </div>
            </KitField>
          </div>
        </div>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('packages')"
          >
            Simpan paket
          </button>
        </div>
      </KitPanel>

      <KitPanel
        title="Happy hour"
        class="flex flex-col"
      >
        <template #right>
          <button
            class="btn btn-soft py-1.5 text-sm"
            @click="rows.happy.push({ name: 'Happy hour', days: [1, 2, 3, 4, 5], start_min: 780, end_min: 1020, rates: {}, active: 1 })"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> Jadwal
          </button>
        </template>
        <p class="text-sm text-ink/70 mb-3">
          Tarif lebih murah di jam sepi. Kalau main melewati batas jam, menit di dalam happy hour pakai tarif murah, sisanya tarif biasa. Tidak berlaku di hari libur.
        </p>
        <KitErr :msg="status.happy?.err" />
        <KitErr
          :msg="status.happy?.ok"
          ok
        />
        <div class="space-y-3">
          <div
            v-for="(h, i) in rows.happy"
            :key="i"
            class="rounded-xl border-2 border-pos p-3 space-y-2"
            :class="{ 'opacity-50': !on(h.active) }"
          >
            <div class="flex gap-3 items-center">
              <input
                v-model="h.name"
                aria-label="Nama"
                class="field flex-1 font-bold"
              >
              <label class="text-sm flex items-center gap-1.5 whitespace-nowrap"><input
                v-model="h.active"
                type="checkbox"
              > Aktif</label>
            </div>
            <div class="grid grid-cols-7 gap-1 sm:gap-1.5">
              <button
                v-for="(d, k) in DAYS"
                :key="k"
                type="button"
                class="h-11 min-w-0 rounded-lg text-[0.75rem] sm:text-sm font-semibold"
                :class="h.days.includes(k) ? 'bg-felt text-tile' : 'bg-pos'"
                @click="h.days = toggle(h.days, k)"
              >
                {{ d }}
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <KitField label="Mulai">
                <input
                  type="time"
                  class="field"
                  :value="toTime(h.start_min)"
                  @change="h.start_min = fromTime(($event.target as HTMLInputElement).value)"
                >
              </KitField>
              <KitField label="Selesai">
                <input
                  type="time"
                  class="field"
                  :value="toTime(h.end_min)"
                  @change="h.end_min = fromTime(($event.target as HTMLInputElement).value)"
                >
              </KitField>
            </div>
            <div class="field-rows grid grid-cols-2 gap-2">
              <KitField
                v-for="t in data.types"
                :key="t.id"
                :label="`Tarif ${t.name} per jam`"
                :hint="`Biasa ${rupiah(Number(t.rate_weekday))}`"
              >
                <KitMoney
                  v-model="h.rates[t.id]!"
                  :label="`Tarif ${t.name}`"
                />
              </KitField>
            </div>
          </div>
        </div>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('happy')"
          >
            Simpan happy hour
          </button>
        </div>
      </KitPanel>

      <KitPanel
        title="Paket jam member (prabayar)"
        class="flex flex-col"
      >
        <template #right>
          <button
            class="btn btn-soft py-1.5 text-sm"
            @click="rows.packs.push({ name: '', minutes: 600, price: '', bonus_points: 0, active: 1 })"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> Paket
          </button>
        </template>
        <p class="text-sm text-ink/70 mb-3">
          Member beli jam main di muka, lalu dipakai untuk bayar sewa meja. Dicatat sebagai titipan sampai jamnya dipakai.
        </p>
        <KitErr :msg="status.packs?.err" />
        <KitErr
          :msg="status.packs?.ok"
          ok
        />
        <div class="space-y-3">
          <div
            v-for="(p, i) in rows.packs"
            :key="i"
            class="rounded-xl border-2 border-pos p-3 space-y-2"
            :class="{ 'opacity-50': !on(p.active) }"
          >
            <div class="flex gap-3 items-center">
              <input
                v-model="p.name"
                aria-label="Nama paket jam"
                class="field flex-1 font-bold"
                placeholder="Paket 10 jam"
              >
              <label class="text-sm flex items-center gap-1.5 whitespace-nowrap"><input
                v-model="p.active"
                type="checkbox"
              > Aktif</label>
            </div>
            <div class="grid grid-cols-[3.5rem_minmax(0,1fr)_5.25rem] gap-2 sm:grid-cols-3">
              <KitField label="Jam">
                <input
                  :value="Math.round(p.minutes / 60)"
                  class="field num"
                  inputmode="numeric"
                  @input="p.minutes = (Number(digits($event)) || 0) * 60"
                >
              </KitField>
              <KitField label="Harga">
                <KitMoney
                  v-model="p.price"
                  label="Harga"
                />
              </KitField>
              <KitField label="Bonus poin">
                <input
                  :value="p.bonus_points"
                  class="field num"
                  inputmode="numeric"
                  @input="p.bonus_points = digits($event)"
                >
              </KitField>
            </div>
          </div>
        </div>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('packs')"
          >
            Simpan paket jam
          </button>
        </div>
      </KitPanel>

      <KitPanel
        title="Hari libur"
        class="flex flex-col"
      >
        <template #right>
          <button
            class="btn btn-soft py-1.5 text-sm"
            @click="rows.holidays.push({ day: '', name: '' })"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> Tanggal
          </button>
        </template>
        <p class="text-sm text-ink/70 mb-3">
          Tanggal merah memakai tarif hari libur.
        </p>
        <KitErr :msg="status.holidays?.err" />
        <KitErr
          :msg="status.holidays?.ok"
          ok
        />
        <ul class="space-y-2">
          <li
            v-for="(h, i) in rows.holidays"
            :key="i"
            class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto]"
          >
            <input
              v-model="h.day"
              aria-label="Tanggal"
              type="date"
              class="field !px-2.5"
            >
            <input
              v-model="h.name"
              aria-label="Nama hari libur"
              class="field order-last col-span-2 sm:order-none sm:col-span-1"
              placeholder="Nama hari libur"
            >
            <button
              aria-label="Hapus"
              class="btn btn-soft !px-3"
              @click="rows.holidays.splice(i, 1)"
            >
              <UIcon
                name="i-lucide-trash-2"
                class="size-4"
              />
            </button>
          </li>
        </ul>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('holidays')"
          >
            Simpan hari libur
          </button>
        </div>
      </KitPanel>

      <KitPanel
        title="Tombol diskon cepat"
        class="flex flex-col xl:col-span-2"
      >
        <template #right>
          <button
            class="btn btn-soft py-1.5 text-sm"
            @click="rows.discounts.push({ name: '', pct: 10, active: 1 })"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> Diskon
          </button>
        </template>
        <p class="text-sm text-ink/70 mb-3">
          Muncul di tagihan supaya kasir tidak mengetik persen sendiri. Batas persetujuan supervisor tetap berlaku.
        </p>
        <KitErr :msg="status.discounts?.err" />
        <KitErr
          :msg="status.discounts?.ok"
          ok
        />
        <ul class="grid grid-cols-1 gap-x-6 gap-y-2 xl:grid-cols-2">
          <li
            v-for="(d, i) in rows.discounts"
            :key="i"
            class="flex flex-wrap sm:flex-nowrap gap-2 items-center"
            :class="{ 'opacity-50': !on(d.active) }"
          >
            <input
              v-model="d.name"
              aria-label="Nama diskon"
              class="field basis-full sm:basis-0 sm:flex-1"
              placeholder="Misalnya Pelajar"
            >
            <input
              v-model="d.pct"
              aria-label="Persen"
              class="field num !w-20"
              inputmode="decimal"
            ><span>%</span>
            <label class="text-sm flex items-center gap-1.5 whitespace-nowrap"><input
              v-model="d.active"
              type="checkbox"
            > Aktif</label>
          </li>
        </ul>
        <div class="mt-auto pt-4">
          <button
            type="button"
            class="btn btn-main w-full"
            @click="save('discounts')"
          >
            Simpan diskon
          </button>
        </div>
      </KitPanel>
    </div>
  </div>
  <KitSkel
    v-else
    kind="page"
  />
</template>
