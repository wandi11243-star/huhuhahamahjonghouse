<script setup lang="ts">
import { durasi, rupiah, tanggal } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Member { id: number, name: string, nickname: string, phone: string, member_code: string, avatar: string | null, blocked: boolean, tag: string | null, games: number, last_play: string | null, balance: number, points: number, hours: number, tier?: { key: string, name: string } | null }

const { get, post } = useApi()
const q = ref('')
const sort = ref<'baru' | 'main'>('baru')
const rows = ref<Member[]>([])
const loaded = ref(false)
const adding = ref(false)
const err = ref('')
const f = reactive({ name: '', nickname: '', phone: '', pin: '', agreed: false })

async function load(): Promise<void> {
  try {
    rows.value = await get<Member[]>('/pos/members', { q: q.value, ...(sort.value === 'main' ? { sort: 'main' } : {}) })
  }
  finally {
    loaded.value = true
  }
}
onMounted(load)
let t: ReturnType<typeof setTimeout> | undefined
watch(q, () => {
  clearTimeout(t)
  t = setTimeout(load, 300)
})
watch(sort, load)

const sum = (k: 'balance' | 'hours' | 'points') => rows.value.reduce((a, m) => a + (Number(m[k]) || 0), 0)

async function register(): Promise<void> {
  err.value = ''
  try {
    const r = await post<{ id: number }>('/pos/members', f)
    adding.value = false
    await navigateTo(`/pos/member/${r.id}`)
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <div>
    <KitTitle>
      Member
      <template #right>
        <button
          type="button"
          class="btn btn-main"
          @click="adding = true"
        >
          <UIcon
            name="i-lucide-user-plus"
            class="size-[17px]"
          /> Daftarkan member
        </button>
      </template>
    </KitTitle>
    <section class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
      <KitStat
        label="Member"
        :value="rows.length"
        :sub="`${rows.filter(m => m.tag).length} punya gantungan NFC`"
      />
      <KitStat
        label="Saldo deposit beredar"
        :value="rupiah(sum('balance'))"
        sub="Titipan, bukan omzet"
      />
      <KitStat
        label="Jam main prabayar"
        :value="durasi(sum('hours'))"
      />
      <KitStat
        label="Poin beredar"
        :value="sum('points').toLocaleString('id-ID')"
      />
    </section>
    <div class="flex flex-wrap gap-2 mb-3">
      <input
        v-model="q"
        aria-label="Cari member"
        class="field max-w-sm flex-1 min-w-64"
        placeholder="Cari nama, nomor HP, atau kode kartu"
      >
      <div class="flex gap-1 rounded-xl bg-white p-1">
        <button
          v-for="[k, l] in ([['baru', 'Terbaru'], ['main', 'Paling sering main']] as const)"
          :key="k"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold"
          :class="sort === k ? 'bg-felt text-tile' : ''"
          @click="sort = k"
        >
          {{ l }}
        </button>
      </div>
    </div>
    <KitSkel
      v-if="!loaded"
      :count="8"
    />
    <div
      v-else
      class="bg-white rounded-2xl overflow-x-auto"
    >
      <table class="w-full text-sm">
        <thead>
          <tr class="text-left text-ink/60">
            <th class="p-3">
              Member
            </th>
            <th class="p-3">
              Kode
            </th>
            <th class="p-3">
              Tier
            </th>
            <th class="p-3 text-right">
              Deposit
            </th>
            <th class="p-3 text-right">
              Jam main
            </th>
            <th class="p-3 text-right">
              Poin
            </th>
            <th class="p-3 text-right">
              Game
            </th>
            <th class="p-3 text-right">
              Terakhir main
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="m in rows"
            :key="m.id"
            class="border-t border-pos hover:bg-pos/50 cursor-pointer"
            @click="navigateTo(`/pos/member/${m.id}`)"
          >
            <td class="p-3">
              <div class="flex items-center gap-2">
                <TileAvatar
                  :id="m.avatar ?? undefined"
                  :size="26"
                />
                <span>
                  <NuxtLink
                    :to="`/pos/member/${m.id}`"
                    class="font-bold"
                    @click.stop
                  >{{ m.nickname }}</NuxtLink>
                  <KitPill
                    v-if="m.blocked"
                    tone="red"
                  >diblokir</KitPill>
                  <span class="block text-xs text-ink/60">{{ m.name }}, {{ m.phone }}</span>
                </span>
              </div>
            </td>
            <td class="p-3 num">
              {{ m.member_code }}
            </td>
            <td class="p-3">
              <KitTierChip :tier="m.tier" />
            </td>
            <td class="p-3 text-right num">
              {{ rupiah(m.balance) }}
            </td>
            <td class="p-3 text-right num">
              {{ durasi(m.hours) }}
            </td>
            <td class="p-3 text-right num">
              {{ m.points }}
            </td>
            <td class="p-3 text-right num">
              {{ m.games }}
            </td>
            <td class="p-3 text-right">
              {{ m.last_play ? tanggal(m.last_play) : '-' }}
            </td>
          </tr>
        </tbody>
      </table>
      <p
        v-if="loaded && !rows.length"
        class="p-4 text-sm text-ink/60"
      >
        Tidak ada member yang cocok.
      </p>
    </div>

    <KitModal
      v-if="adding"
      title="Daftarkan member"
      @close="adding = false"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <KitField label="Nama lengkap">
          <input
            v-model="f.name"
            class="field"
          >
        </KitField>
        <KitField label="Nama panggilan di ranking">
          <input
            v-model="f.nickname"
            class="field"
            maxlength="16"
          >
        </KitField>
        <KitField label="Nomor HP">
          <input
            v-model="f.phone"
            class="field num"
            inputmode="tel"
          >
        </KitField>
        <KitField
          label="PIN 6 angka, diketik sendiri oleh tamu"
          hint="PIN dipakai untuk masuk aplikasi dan membayar dengan deposit."
        >
          <input
            v-model="f.pin"
            class="field num tracking-widest"
            type="password"
            inputmode="numeric"
            maxlength="6"
          >
        </KitField>
        <label class="flex gap-3 rounded-xl bg-tile-dim p-3 text-sm">
          <input
            v-model="f.agreed"
            type="checkbox"
            class="mt-1 size-5 accent-[#138A3F]"
          >
          <span>Tamu berusia 18 tahun ke atas dan setuju aturan rumah: bermain tanpa taruhan, skor dan poin tidak bisa ditukar uang, deposit hanya untuk membayar di Huhu Haha.</span>
        </label>
        <button
          type="button"
          class="btn btn-main w-full"
          @click="register"
        >
          Daftarkan
        </button>
      </div>
    </KitModal>
  </div>
</template>
