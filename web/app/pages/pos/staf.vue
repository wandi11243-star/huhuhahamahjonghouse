<script setup lang="ts">
import { durasi, jam, parseServerTime, rupiah, tanggal, todayKey } from '~/utils/format'
import { ROLE_LABEL } from '~/utils/nav'
import type { StaffRole } from '~/types/api'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface StaffRow { id: number, name: string, username: string | null, has_password: boolean | number, role: StaffRole, phone: string | null, supervisor: boolean | number, active: boolean | number }
interface Att { day: string, rows: { id: number, name: string, role: string, clock_in: string, clock_out: string | null }[], mine: { clock_in: string } | null }
interface Summary { name: string, days: number, minutes: number }
interface ShiftRow { id: number, staff_name: string, opened_at: string, closed_at: string | null, expected_cash: number | null, counted_cash: number | null, note: string | null }
interface Edit { id?: number, name: string, username: string, password: string, phone: string, role: StaffRole, supervisor: boolean, active: boolean, pin: string }

const ROLE_NOTE: Record<string, string> = { kasir: 'Buka meja, tagihan, bayar, deposit, tutup shift.', floor: 'Buka meja, pesanan, skor, antrian. Tidak bisa menerima uang.' }

const { staff } = useSession()
const { get, post } = useApi()
const isOwner = computed(() => staff.value?.role === 'owner')
const today = todayKey()
const err = ref('')
const msg = ref('')

const att = ref<Att | null>(null)
const list = ref<StaffRow[]>([])
const summary = ref<Summary[] | null>(null)
const shifts = ref<ShiftRow[] | null>(null)
const monthStart = `${today.slice(0, 8)}01`
const weekStart = (() => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 6)
  return d.toISOString().slice(0, 10)
})()
const from = ref(monthStart)
const edit = ref<Edit | null>(null)

async function act(fn: () => Promise<unknown>, ok = ''): Promise<boolean> {
  err.value = ''
  try {
    await fn()
    if (ok) {
      msg.value = ok
    }
    return true
  }
  catch (e) {
    err.value = (e as Error).message
    return false
  }
}
async function load(): Promise<void> {
  await act(async () => {
    att.value = await get<Att>('/pos/attendance')
    if (isOwner.value) {
      list.value = await get<StaffRow[]>('/pos/staff')
      shifts.value = await get<ShiftRow[]>('/pos/shifts')
    }
  })
}
async function loadSummary(): Promise<void> {
  if (isOwner.value) {
    summary.value = await get<Summary[]>('/pos/attendance/summary', { from: from.value, to: today }).catch(() => [])
  }
}
onMounted(() => {
  void load()
  void loadSummary()
})
watch(from, loadSummary)

async function clock(): Promise<void> {
  if (await act(() => post('/pos/attendance/clock'), att.value?.mine ? 'Absen pulang tercatat' : 'Absen masuk tercatat')) {
    await load()
  }
}
function openEdit(s?: StaffRow): void {
  edit.value = s
    ? { id: s.id, name: s.name, username: s.username ?? '', password: '', phone: s.phone ?? '', role: s.role, supervisor: Boolean(s.supervisor), active: Boolean(s.active), pin: '' }
    : { name: '', username: '', password: '', phone: '', role: 'kasir', supervisor: false, active: true, pin: '' }
}
async function save(): Promise<void> {
  const e = edit.value
  if (!e) {
    return
  }
  const body: Record<string, unknown> = { name: e.name, role: e.role, phone: e.phone || undefined, supervisor: e.supervisor }
  if (e.id) {
    body.id = e.id
    body.active = e.active
  }
  body.username = e.username || undefined
  if (e.password) {
    body.password = e.password
  }
  if (e.pin) {
    body.pin = e.pin
  }
  if (await act(() => post('/pos/staff', body), 'Staf disimpan')) {
    edit.value = null
    await load()
  }
}
const worked = (r: { clock_in: string, clock_out: string | null }) => (r.clock_out ? durasi((parseServerTime(r.clock_out) - parseServerTime(r.clock_in)) / 60000) : '')
const shiftDiff = (s: ShiftRow) => (s.closed_at && s.counted_cash !== null ? Number(s.counted_cash) - Number(s.expected_cash) : null)
</script>

<template>
  <div>
    <KitTitle>{{ isOwner ? 'Staf & absen' : 'Absen & shift' }}</KitTitle>
    <KitErr :msg="err" />
    <KitErr
      :msg="msg"
      ok
    />
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <KitPanel title="Absen hari ini">
        <template #right>
          <button
            v-if="att"
            type="button"
            class="btn py-1.5"
            :class="att.mine ? 'btn-soft' : 'btn-main'"
            @click="clock"
          >
            <UIcon
              :name="att.mine ? 'i-lucide-log-out' : 'i-lucide-log-in'"
              class="size-[15px]"
            /> {{ att.mine ? 'Absen pulang' : 'Absen masuk' }}
          </button>
        </template>
        <p
          v-if="att?.mine"
          class="text-sm mb-2 rounded-lg bg-pos px-3 py-2"
        >
          Kamu masuk jam {{ jam(att.mine.clock_in) }}.
        </p>
        <ul class="divide-y divide-pos text-sm">
          <li
            v-for="r in att?.rows ?? []"
            :key="r.id"
            class="py-2 flex justify-between gap-2"
          >
            <span><b>{{ r.name }}</b> <span class="text-ink/60">{{ ROLE_LABEL[r.role as StaffRole] ?? r.role }}</span></span>
            <span class="num"><UIcon
              name="i-lucide-clock"
              class="size-3 align-[-1px]"
            /> {{ jam(r.clock_in) }}{{ r.clock_out ? `-${jam(r.clock_out)}, ${worked(r)}` : ', masih di venue' }}</span>
          </li>
        </ul>
        <p
          v-if="att && !att.rows.length"
          class="text-sm text-ink/60"
        >
          Belum ada yang absen.
        </p>
      </KitPanel>

      <PosShiftCard v-if="staff?.role !== 'floor'" />

      <KitPanel
        v-if="isOwner"
        title="Akun staf"
      >
        <template #right>
          <button
            type="button"
            class="btn btn-main py-1.5 text-sm"
            @click="openEdit()"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-[15px]"
            /> Staf
          </button>
        </template>
        <ul class="divide-y divide-pos">
          <li
            v-for="s in list"
            :key="s.id"
            class="py-2.5 flex items-center gap-3"
            :class="s.active ? '' : 'opacity-50'"
          >
            <span class="size-9 rounded-full bg-felt text-tile grid place-items-center font-bold">{{ s.name[0] }}</span>
            <span class="flex-1 min-w-0"><b>{{ s.name }}</b>
              <KitPill
                v-if="s.supervisor && s.role !== 'owner'"
                tone="gold"
              >supervisor</KitPill>
              <KitPill v-if="!s.active">nonaktif</KitPill>
              <KitPill
                v-if="!s.has_password"
                tone="gold"
              >belum ada password</KitPill>
              <span class="block text-xs text-ink/60">{{ ROLE_LABEL[s.role] }}{{ s.username ? `, ${s.username}` : '' }}{{ s.phone ? `, ${s.phone}` : '' }}</span></span>
            <button
              type="button"
              class="text-sm underline"
              @click="openEdit(s)"
            >
              Ubah
            </button>
          </li>
        </ul>
        <p class="text-xs text-ink/60 mt-2">
          Supervisor bisa menyetujui diskon besar, pembatalan tagihan, dan perubahan diskon dengan PIN-nya sendiri.
        </p>
      </KitPanel>

      <KitPanel
        v-if="isOwner"
        title="Rekap kehadiran"
      >
        <template #right>
          <div class="flex gap-1">
            <button
              v-for="[f, l] in [[monthStart, 'Bulan ini'], [weekStart, '7 hari']]"
              :key="l"
              type="button"
              class="btn py-1 text-xs"
              :class="from === f ? 'btn-main' : 'btn-soft'"
              @click="from = f!"
            >
              {{ l }}
            </button>
          </div>
        </template>
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-ink/60">
              <th class="py-1">
                Staf
              </th>
              <th>Hari</th>
              <th class="text-right">
                Jam kerja
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in summary ?? []"
              :key="r.name"
              class="border-t border-pos"
            >
              <td class="py-1.5 font-semibold">
                {{ r.name }}
              </td>
              <td class="num">
                {{ r.days }}
              </td>
              <td class="text-right num">
                {{ durasi(Number(r.minutes)) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="summary && !summary.length"
          class="text-sm text-ink/60"
        >
          Belum ada data.
        </p>
      </KitPanel>

      <KitPanel
        v-if="isOwner"
        title="Riwayat shift"
      >
        <ul class="divide-y divide-pos text-sm max-h-96 overflow-y-auto">
          <li
            v-for="s in shifts ?? []"
            :key="s.id"
            class="py-2 flex justify-between gap-2"
          >
            <span><b>{{ s.staff_name }}</b> {{ tanggal(s.opened_at) }} {{ jam(s.opened_at) }}{{ s.closed_at ? `-${jam(s.closed_at)}` : ', masih buka' }}<span
              v-if="s.note"
              class="block text-xs text-ink/60"
            >{{ s.note }}</span></span>
            <b
              v-if="shiftDiff(s) !== null"
              class="num"
              :class="shiftDiff(s)! < 0 ? 'text-red-dot' : shiftDiff(s)! > 0 ? 'text-bamboo' : ''"
            >{{ shiftDiff(s) ? rupiah(shiftDiff(s)) : 'pas' }}</b>
          </li>
        </ul>
        <p
          v-if="shifts && !shifts.length"
          class="text-sm text-ink/60"
        >
          Belum ada shift.
        </p>
      </KitPanel>
    </div>

    <KitModal
      v-if="edit"
      :title="edit.id ? `Ubah ${edit.name}` : 'Staf baru'"
      @close="edit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <KitField label="Nama">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField
          label="Username"
          hint="Huruf kecil atau angka, tanpa spasi. Dipakai untuk masuk."
        >
          <input
            v-model="edit.username"
            class="field"
            autocomplete="off"
            autocapitalize="none"
            maxlength="30"
          >
        </KitField>
        <KitField
          :label="edit.id ? 'Password baru (kosongkan kalau tidak diganti)' : 'Password'"
          hint="Minimal 8 karakter."
        >
          <input
            v-model="edit.password"
            class="field"
            type="password"
            autocomplete="new-password"
            maxlength="100"
          >
        </KitField>
        <KitField label="Nomor HP">
          <input
            v-model="edit.phone"
            class="field num"
            inputmode="tel"
          >
        </KitField>
        <template v-if="edit.role !== 'owner'">
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="r in (['kasir', 'floor'] as const)"
              :key="r"
              type="button"
              class="rounded-xl p-3 text-left border-2"
              :class="edit.role === r ? 'border-felt bg-felt text-tile' : 'border-pos'"
              @click="edit.role = r"
            >
              <b class="block">{{ ROLE_LABEL[r] }}</b><span class="text-xs opacity-80">{{ ROLE_NOTE[r] }}</span>
            </button>
          </div>
          <label class="flex gap-2 text-sm"><input
            v-model="edit.supervisor"
            type="checkbox"
          > Supervisor</label>
        </template>
        <KitField
          v-if="edit.supervisor || edit.role === 'owner'"
          :label="edit.id ? 'PIN persetujuan (kosongkan kalau tidak diganti)' : 'PIN persetujuan 6 angka'"
          hint="Untuk menyetujui diskon besar dan pembatalan di layar kasir."
        >
          <input
            v-model="edit.pin"
            class="field num tracking-widest"
            inputmode="numeric"
            maxlength="6"
            @input="edit.pin = edit.pin.replace(/\D/g, '')"
          >
        </KitField>
        <label
          v-if="edit.id && edit.id !== staff?.id"
          class="flex gap-2 text-sm"
        ><input
          v-model="edit.active"
          type="checkbox"
        > Aktif</label>
        <button
          type="button"
          class="btn btn-main w-full"
          :disabled="edit.name.length < 2 || edit.username.length < 3 || (!edit.id && edit.password.length < 8)"
          @click="save"
        >
          Simpan
        </button>
      </div>
    </KitModal>
  </div>
</template>
