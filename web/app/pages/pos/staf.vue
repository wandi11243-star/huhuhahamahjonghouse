<script setup lang="ts">
import { jam, rupiah, tanggal } from '~/utils/format'
import { AREAS, builtinChoices, DEFAULT_PERMS, LEVEL_LABEL, levelOf, MONEY_AREAS, PARTIAL_AREAS } from '~/utils/access'
import type { Perms } from '~/utils/access'
import { ROLE_LABEL } from '~/utils/nav'
import type { StaffRole } from '~/types/api'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface StaffRow { id: number, name: string, username: string | null, has_password: boolean | number, role: StaffRole, role_id: number | null, phone: string | null, supervisor: boolean | number, active: boolean | number }
/** Peran buatan pemilik. base: kasir boleh pegang uang, floor tidak. */
interface RoleRow { id: number, name: string, base: 'kasir' | 'floor', perms: Perms, staff: number }
interface RoleEdit { id?: number, name: string, base: 'kasir' | 'floor', perms: Perms }
interface ShiftRow { id: number, staff_name: string, opened_at: string, closed_at: string | null, expected_cash: number | null, counted_cash: number | null, note: string | null }
interface Edit { id?: number, name: string, username: string, password: string, phone: string, role: StaffRole, roleId: number | null, supervisor: boolean, active: boolean, pin: string, hadPin: boolean, wasOwner: boolean }

const ROLES = ['owner', 'kasir', 'floor'] as const
const ROLE_NOTE: Record<string, string> = { owner: 'Semua menu: laporan, keuangan, harga, pengaturan, dan akun staf.', kasir: 'Buka meja, tagihan, bayar, deposit, tutup shift.', floor: 'Buka meja, pesanan, skor, antrian. Tidak bisa menerima uang.' }

const { staff } = useSession()
const { get, post } = useApi()
const err = ref('')
const msg = ref('')

const list = ref<StaffRow[]>([])
const roles = ref<RoleRow[]>([])
const roleEdit = ref<RoleEdit | null>(null)
/** Peran bawaan: hanya menu yang diubah pemilik yang tersimpan. */
type Builtin = 'kasir' | 'floor'
const builtin = ref<Record<Builtin, Perms>>({ kasir: {}, floor: {} })
const builtinEdit = ref<{ role: Builtin, perms: Perms } | null>(null)
const builtinPerms = (role: Builtin): Perms => Object.fromEntries(AREAS.map(([k]) => [k, levelOf(role, builtin.value[role], k)]))
/** Menu yang bisa diatur untuk peran bawaan yang sedang dibuka, beserta pilihannya. */
const builtinRows = computed(() => {
  const role = builtinEdit.value?.role
  return role
    ? AREAS.map(([key, label, note]) => ({ key, label, note, choices: builtinChoices(role, key) })).filter(r => r.choices.length)
    : []
})
const builtinValue = (area: string): number | null => builtinEdit.value?.perms[area] ?? null
function setBuiltin(area: string, value: number | null): void {
  if (builtinEdit.value) {
    const rest = Object.fromEntries(Object.entries(builtinEdit.value.perms).filter(([k]) => k !== area))
    builtinEdit.value.perms = value === null ? rest : { ...rest, [area]: value }
  }
}
async function saveBuiltin(): Promise<void> {
  const b = builtinEdit.value
  if (b && await act(() => post('/pos/staff/roles/builtin', b), 'Hak akses disimpan')) {
    builtinEdit.value = null
    await load()
  }
}
const roleName = (s: StaffRow): string => roles.value.find(r => r.id === s.role_id)?.name ?? ROLE_LABEL[s.role]
/** Ringkas: menu yang bisa dikelola dan yang hanya dilihat. */
function permSummary(perms: Perms): string {
  const pick = (n: number) => AREAS.filter(([k]) => (perms[k] ?? 0) === n).map(([, l]) => l)
  const manage = pick(2)
  const view = pick(1)
  return [manage.length ? `Kelola: ${manage.join(', ')}` : '', view.length ? `Lihat: ${view.join(', ')}` : ''].filter(Boolean).join('. ') || 'Belum ada menu yang dibuka'
}
function openRole(r?: RoleRow): void {
  roleEdit.value = r
    ? { id: r.id, name: r.name, base: r.base, perms: { ...r.perms } }
    : { name: '', base: 'floor', perms: { ...DEFAULT_PERMS.floor } }
}
async function saveRole(): Promise<void> {
  const r = roleEdit.value
  if (r && await act(() => post('/pos/staff/roles', r), 'Peran disimpan')) {
    roleEdit.value = null
    await load()
  }
}
async function deleteRole(): Promise<void> {
  const r = roleEdit.value
  if (!r?.id || !window.confirm(`Hapus peran ${r.name}? Staf yang memakainya kembali ke peran ${r.base === 'kasir' ? 'Kasir' : 'Staf lantai'}.`)) {
    return
  }
  if (await act(() => post(`/pos/staff/roles/${r.id}/delete`), 'Peran dihapus')) {
    roleEdit.value = null
    await load()
  }
}
const shifts = ref<ShiftRow[] | null>(null)
const loaded = ref(false)
const edit = ref<Edit | null>(null)
const groups = computed(() => [
  { title: 'Pemilik', rows: list.value.filter(s => s.role === 'owner') },
  { title: 'Kasir dan floor', rows: list.value.filter(s => s.role !== 'owner') },
])
const isSelf = computed(() => Boolean(edit.value?.id && edit.value.id === staff.value?.id))
const needsPin = computed(() => {
  const e = edit.value
  return Boolean(e && (e.role === 'owner' || e.supervisor) && !e.hadPin && e.pin.length !== 6)
})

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
    list.value = await get<StaffRow[]>('/pos/staff')
    const r = await get<{ roles: RoleRow[], builtin: Record<Builtin, Perms> }>('/pos/staff/roles')
    roles.value = r.roles
    builtin.value = r.builtin
    shifts.value = await get<ShiftRow[]>('/pos/shifts')
  })
  loaded.value = true
}
onMounted(load)

function openEdit(s?: StaffRow): void {
  edit.value = s
    ? { id: s.id, name: s.name, username: s.username ?? '', password: '', phone: s.phone ?? '', role: s.role, roleId: s.role_id, supervisor: Boolean(s.supervisor), active: Boolean(s.active), pin: '', hadPin: s.role === 'owner' || Boolean(s.supervisor), wasOwner: s.role === 'owner' }
    : { name: '', username: '', password: '', phone: '', role: 'kasir', roleId: null, supervisor: false, active: true, pin: '', hadPin: false, wasOwner: false }
}
async function save(): Promise<void> {
  const e = edit.value
  if (!e) {
    return
  }
  const body: Record<string, unknown> = { name: e.name, role: e.role, role_id: e.role === 'owner' ? null : e.roleId, phone: e.phone || undefined, supervisor: e.role === 'owner' || e.supervisor }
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
const shiftDiff = (s: ShiftRow) => (s.closed_at && s.counted_cash !== null ? Number(s.counted_cash) - Number(s.expected_cash) : null)
</script>

<template>
  <div>
    <KitTitle>Staf</KitTitle>
    <KitErr :msg="err" />
    <KitErr
      :msg="msg"
      ok
    />
    <KitSkel
      v-if="!loaded"
      kind="page"
    />
    <div
      v-else
      class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start"
    >
      <KitPanel title="Akun staf">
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
        <template
          v-for="g in groups"
          :key="g.title"
        >
          <h3 class="mt-3 first:mt-0 text-xs font-bold uppercase tracking-wide text-ink/60">
            {{ g.title }} ({{ g.rows.filter(s => s.active).length }} aktif)
          </h3>
          <p
            v-if="!g.rows.length"
            class="text-sm text-ink/60 py-2"
          >
            Belum ada.
          </p>
          <ul class="divide-y divide-pos">
            <li
              v-for="s in g.rows"
              :key="s.id"
              class="py-2.5 flex items-center gap-3"
              :class="s.active ? '' : 'opacity-50'"
            >
              <span
                class="size-9 rounded-full grid place-items-center font-bold"
                :class="s.role === 'owner' ? 'bg-cinnabar text-white' : 'bg-felt text-tile'"
              >{{ s.name[0] }}</span>
              <span class="flex-1 min-w-0"><b>{{ s.name }}</b>
                <KitPill
                  v-if="s.supervisor && s.role !== 'owner'"
                  tone="gold"
                >supervisor</KitPill>
                <KitPill v-if="s.id === staff?.id">akun Anda</KitPill>
                <KitPill v-if="!s.active">nonaktif</KitPill>
                <KitPill
                  v-if="!s.has_password"
                  tone="gold"
                >belum ada password</KitPill>
                <span class="block text-xs text-ink/60">{{ roleName(s) }}{{ s.username ? `, ${s.username}` : '' }}{{ s.phone ? `, ${s.phone}` : '' }}</span></span>
              <button
                type="button"
                class="btn btn-xs btn-line"
                @click="openEdit(s)"
              >
                Ubah
              </button>
            </li>
          </ul>
        </template>
        <p class="text-xs text-ink/60 mt-2">
          Pemilik boleh lebih dari satu. Akun yang sedang Anda pakai tidak bisa dinonaktifkan atau diturunkan perannya; minta pemilik lain yang mengubahnya.
          Supervisor bisa menyetujui diskon besar, pembatalan tagihan, dan perubahan diskon dengan PIN-nya sendiri.
        </p>
      </KitPanel>

      <KitPanel
        title="Peran & hak akses"
        icon="i-lucide-shield-check"
      >
        <template #right>
          <button
            type="button"
            class="btn btn-main py-1.5 text-sm"
            @click="openRole()"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-[15px]"
            /> Peran
          </button>
        </template>
        <p class="text-sm text-ink/70">
          Tekan satu peran untuk mengatur menu yang bisa dibuka. Butuh peran lain? Buat sendiri, lalu pilih di akun staf.
        </p>
        <ul class="mt-3 space-y-2">
          <li class="rounded-xl bg-pos px-3 py-2.5 text-sm">
            <b>Pemilik</b> <KitPill>bawaan</KitPill>
            <span class="mt-0.5 block text-xs text-ink/60">Selalu bisa membuka semua menu.</span>
          </li>
          <li
            v-for="b in (['kasir', 'floor'] as const)"
            :key="b"
          >
            <button
              type="button"
              class="w-full rounded-xl border-2 border-line px-3 py-2.5 text-left text-sm hover:border-felt"
              @click="builtinEdit = { role: b, perms: { ...builtin[b] } }"
            >
              <span class="flex flex-wrap items-center gap-2">
                <b>{{ ROLE_LABEL[b] }}</b>
                <KitPill>bawaan</KitPill>
                <KitPill :tone="b === 'kasir' ? 'gold' : undefined">{{ b === 'kasir' ? 'boleh pegang uang' : 'tanpa uang' }}</KitPill>
                <span
                  v-if="Object.keys(builtin[b]).length"
                  class="text-xs text-ink/60"
                >{{ Object.keys(builtin[b]).length }} menu diubah</span>
              </span>
              <span class="mt-1 block text-xs text-ink/70">{{ permSummary(builtinPerms(b)) }}</span>
            </button>
          </li>
          <li
            v-for="r in roles"
            :key="r.id"
          >
            <button
              type="button"
              class="w-full rounded-xl border-2 border-line px-3 py-2.5 text-left text-sm hover:border-felt"
              @click="openRole(r)"
            >
              <span class="flex flex-wrap items-center gap-2">
                <b>{{ r.name }}</b>
                <KitPill :tone="r.base === 'kasir' ? 'gold' : undefined">{{ r.base === 'kasir' ? 'boleh pegang uang' : 'tanpa uang' }}</KitPill>
                <span class="text-xs text-ink/60">{{ r.staff }} staf</span>
              </span>
              <span class="mt-1 block text-xs text-ink/70">{{ permSummary(r.perms) }}</span>
            </button>
          </li>
        </ul>
      </KitPanel>

      <KitPanel title="Riwayat shift">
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
        <p
          v-if="isSelf && edit.wasOwner"
          class="text-sm text-ink/70"
        >
          Peran: <b>{{ ROLE_LABEL.owner }}</b>. Peran akun Anda sendiri hanya bisa diubah oleh pemilik lain.
        </p>
        <div
          v-else
          class="grid grid-cols-1 sm:grid-cols-3 gap-2"
          role="group"
          aria-label="Peran"
        >
          <button
            v-for="r in ROLES"
            :key="r"
            type="button"
            :aria-pressed="edit.role === r"
            class="rounded-xl p-3 text-left border-2"
            :class="edit.role === r ? (r === 'owner' ? 'border-cinnabar bg-cinnabar text-white' : 'border-felt bg-felt text-tile') : 'border-pos'"
            @click="edit.role = r"
          >
            <b class="block">{{ ROLE_LABEL[r] }}</b><span class="text-xs opacity-80">{{ ROLE_NOTE[r] }}</span>
          </button>
        </div>
        <KitField
          v-if="roles.length && !(isSelf && edit.wasOwner)"
          label="Peran buatan"
          hint="Pilih salah satu supaya izinnya mengikuti peran itu. Kosongkan untuk memakai peran bawaan di atas."
        >
          <select
            :value="edit.role === 'owner' ? '' : edit.roleId ?? ''"
            class="field"
            :disabled="edit.role === 'owner'"
            @change="edit.roleId = Number(($event.target as HTMLSelectElement).value) || null"
          >
            <option value="">
              Tidak ada (pakai peran bawaan)
            </option>
            <option
              v-for="r in roles"
              :key="r.id"
              :value="r.id"
            >
              {{ r.name }}
            </option>
          </select>
        </KitField>
        <label
          v-if="edit.role !== 'owner'"
          class="flex gap-2 text-sm"
        ><input
          v-model="edit.supervisor"
          type="checkbox"
        > Supervisor</label>
        <KitField
          v-if="edit.supervisor || edit.role === 'owner'"
          :label="edit.hadPin ? 'PIN persetujuan (kosongkan kalau tidak diganti)' : 'PIN persetujuan 6 angka'"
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
          :disabled="edit.name.length < 2 || edit.username.length < 3 || (!edit.id && edit.password.length < 8) || needsPin"
          @click="save"
        >
          Simpan
        </button>
      </div>
    </KitModal>

    <KitModal
      v-if="builtinEdit"
      :title="`Hak akses ${ROLE_LABEL[builtinEdit.role]}`"
      @close="builtinEdit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-4">
        <p class="text-sm text-ink/70">
          Berlaku untuk semua staf dengan peran {{ ROLE_LABEL[builtinEdit.role] }}. Menu yang tidak bisa dibuka hilang dari menu samping mereka.
        </p>
        <ul class="divide-y divide-pos rounded-xl border-2 border-pos">
          <li
            v-for="r in builtinRows"
            :key="r.key"
            class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5"
          >
            <span class="min-w-40 flex-1">
              <b class="block text-sm">{{ r.label }}</b>
              <span class="text-xs text-ink/60">{{ r.choices.length > 3 ? PARTIAL_AREAS[r.key] : r.note }}</span>
            </span>
            <span
              class="grid gap-1 bg-pos p-1"
              :class="r.choices.length > 3 ? 'grid-cols-2 rounded-3xl' : 'grid-cols-3 rounded-full'"
              role="radiogroup"
              :aria-label="`Akses ${r.label}`"
            >
              <button
                v-for="[value, label] in r.choices"
                :key="label"
                type="button"
                role="radio"
                :aria-checked="builtinValue(r.key) === value"
                class="min-h-9 rounded-full px-3 text-xs font-bold whitespace-nowrap"
                :class="builtinValue(r.key) !== value ? 'text-ink/70' : label === 'Tidak bisa' ? 'bg-ink text-white' : label === 'Lihat saja' ? 'bg-blue-dot text-white' : 'bg-felt text-tile'"
                @click="setBuiltin(r.key, value)"
              >
                {{ label }}
              </button>
            </span>
          </li>
        </ul>
        <p
          v-if="builtinEdit.role === 'floor'"
          class="text-xs text-ink/60"
        >
          Tutup kasir dan Laporan tidak ada di sini karena staf lantai tidak memegang uang. Untuk itu pakai peran Kasir, atau buat peran yang boleh pegang uang.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="btn btn-main flex-1"
            @click="saveBuiltin"
          >
            Simpan hak akses
          </button>
          <button
            v-if="Object.keys(builtinEdit.perms).length"
            type="button"
            class="btn btn-soft"
            @click="builtinEdit.perms = {}"
          >
            Kembalikan bawaan
          </button>
        </div>
      </div>
    </KitModal>

    <KitModal
      v-if="roleEdit"
      :title="roleEdit.id ? `Ubah peran ${roleEdit.name}` : 'Peran baru'"
      @close="roleEdit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-4">
        <KitField label="Nama peran">
          <input
            v-model="roleEdit.name"
            class="field"
            maxlength="40"
            placeholder="Misalnya: Supervisor lantai"
          >
        </KitField>
        <div
          class="grid grid-cols-1 gap-2 sm:grid-cols-2"
          role="group"
          aria-label="Boleh pegang uang"
        >
          <button
            v-for="[b, l, n] in ([['kasir', 'Boleh pegang uang', 'Terima bayar, deposit, uang muka, tutup kasir.'], ['floor', 'Tanpa uang', 'Tidak bisa menerima bayar walau menu Meja dikelola.']] as const)"
            :key="b"
            type="button"
            :aria-pressed="roleEdit.base === b"
            class="rounded-xl border-2 p-3 text-left"
            :class="roleEdit.base === b ? 'border-felt bg-felt text-tile' : 'border-pos'"
            @click="roleEdit.base = b"
          >
            <b class="block">{{ l }}</b><span class="text-xs opacity-80">{{ n }}</span>
          </button>
        </div>
        <div>
          <p class="mb-2 text-sm font-bold">
            Hak akses tiap menu
          </p>
          <ul class="divide-y divide-pos rounded-xl border-2 border-pos">
            <li
              v-for="[k, l, n] in AREAS.filter(([key]) => roleEdit?.base !== 'floor' || !MONEY_AREAS.includes(key))"
              :key="k"
              class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5"
            >
              <span class="min-w-40 flex-1">
                <b class="block text-sm">{{ l }}</b>
                <span class="text-xs text-ink/60">{{ n }}</span>
              </span>
              <span
                class="grid grid-cols-3 gap-1 rounded-full bg-pos p-1"
                role="radiogroup"
                :aria-label="`Akses ${l}`"
              >
                <button
                  v-for="(label, lv) in LEVEL_LABEL"
                  :key="lv"
                  type="button"
                  role="radio"
                  :aria-checked="(roleEdit.perms[k] ?? 0) === lv"
                  class="min-h-9 rounded-full px-3 text-xs font-bold whitespace-nowrap"
                  :class="(roleEdit.perms[k] ?? 0) === lv ? (lv === 0 ? 'bg-ink text-white' : lv === 1 ? 'bg-blue-dot text-white' : 'bg-felt text-tile') : 'text-ink/70'"
                  @click="roleEdit.perms[k] = lv"
                >
                  {{ label }}
                </button>
              </span>
            </li>
          </ul>
          <p class="mt-2 text-xs text-ink/60">
            Akun staf dan peran hanya bisa diatur pemilik. Lihat saja: halamannya terbuka, tapi tombol simpan dan ubah ditolak.
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="btn btn-main flex-1"
            :disabled="roleEdit.name.trim().length < 2"
            @click="saveRole"
          >
            Simpan peran
          </button>
          <button
            v-if="roleEdit.id"
            type="button"
            class="btn btn-soft"
            @click="deleteRole"
          >
            Hapus
          </button>
        </div>
      </div>
    </KitModal>
  </div>
</template>
