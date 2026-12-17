<script setup lang="ts">
import { jam, rupiah, tanggal } from '~/utils/format'
import { ROLE_LABEL } from '~/utils/nav'
import type { StaffRole } from '~/types/api'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface StaffRow { id: number, name: string, username: string | null, has_password: boolean | number, role: StaffRole, phone: string | null, supervisor: boolean | number, active: boolean | number }
interface ShiftRow { id: number, staff_name: string, opened_at: string, closed_at: string | null, expected_cash: number | null, counted_cash: number | null, note: string | null }
interface Edit { id?: number, name: string, username: string, password: string, phone: string, role: StaffRole, supervisor: boolean, active: boolean, pin: string, hadPin: boolean, wasOwner: boolean }

const ROLES = ['owner', 'kasir', 'floor'] as const
const ROLE_NOTE: Record<string, string> = { owner: 'Semua menu: laporan, keuangan, harga, pengaturan, dan akun staf.', kasir: 'Buka meja, tagihan, bayar, deposit, tutup shift.', floor: 'Buka meja, pesanan, skor, antrian. Tidak bisa menerima uang.' }

const { staff } = useSession()
const { get, post } = useApi()
const err = ref('')
const msg = ref('')

const list = ref<StaffRow[]>([])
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
    shifts.value = await get<ShiftRow[]>('/pos/shifts')
  })
  loaded.value = true
}
onMounted(load)

function openEdit(s?: StaffRow): void {
  edit.value = s
    ? { id: s.id, name: s.name, username: s.username ?? '', password: '', phone: s.phone ?? '', role: s.role, supervisor: Boolean(s.supervisor), active: Boolean(s.active), pin: '', hadPin: s.role === 'owner' || Boolean(s.supervisor), wasOwner: s.role === 'owner' }
    : { name: '', username: '', password: '', phone: '', role: 'kasir', supervisor: false, active: true, pin: '', hadPin: false, wasOwner: false }
}
async function save(): Promise<void> {
  const e = edit.value
  if (!e) {
    return
  }
  const body: Record<string, unknown> = { name: e.name, role: e.role, phone: e.phone || undefined, supervisor: e.role === 'owner' || e.supervisor }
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
                <span class="block text-xs text-ink/60">{{ ROLE_LABEL[s.role] }}{{ s.username ? `, ${s.username}` : '' }}{{ s.phone ? `, ${s.phone}` : '' }}</span></span>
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
          role="radiogroup"
          aria-label="Peran"
        >
          <button
            v-for="r in ROLES"
            :key="r"
            type="button"
            role="radio"
            :aria-checked="edit.role === r"
            class="rounded-xl p-3 text-left border-2"
            :class="edit.role === r ? (r === 'owner' ? 'border-cinnabar bg-cinnabar text-white' : 'border-felt bg-felt text-tile') : 'border-pos'"
            @click="edit.role = r"
          >
            <b class="block">{{ ROLE_LABEL[r] }}</b><span class="text-xs opacity-80">{{ ROLE_NOTE[r] }}</span>
          </button>
        </div>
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
  </div>
</template>
