<script setup lang="ts">
import type { HandRow } from '~/types/game'

/** Hand milik satu member dari semua meja, untuk mencari dan menghapus yang salah input. */
interface Own { seat: number, points: number, counted: boolean, from: string | null, to: string | null }
type Row = HandRow & { game_id: number, table_name: string | null, rule: string, voided_by: string | null, own: Own[] }
interface Info { member: { id: number, nickname: string, name: string, avatar: string | null }, points: number }

const props = defineProps<{ member: number, tables: { id: number, name: string }[] }>()
const emit = defineEmits<{ changed: [] }>()
const { post } = useApi()
const { rows, meta, page, filters, error, loading, reload } = useList<Row, Info>(() => `/pos/hands?member=${props.member}`, { from: '', to: '', table: '', status: '' })
const remove = ref<Row | null>(null)
const busy = ref(0)
const err = ref('')
const filtered = computed(() => Object.values(filters).some(v => v !== ''))

const fmt = (n: number): string => (n > 0 ? '+' : '') + n.toLocaleString('id-ID')
const tone = (n: number): string => (n > 0 ? 'text-bamboo' : n < 0 ? 'text-red-dot' : 'text-ink/60')

function clear(): void {
  for (const k of Object.keys(filters)) filters[k] = ''
}
async function done(): Promise<void> {
  await reload()
  emit('changed')
}
async function restore(h: Row): Promise<void> {
  busy.value = h.id
  err.value = ''
  try {
    await post(`/pos/hands/${h.id}/restore`)
    await done()
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = 0
  }
}
const voidHand = async (reason: string): Promise<void> => {
  await post(`/pos/hands/${remove.value?.id}/void`, { reason })
  await done()
}
</script>

<template>
  <div>
    <section class="mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4">
      <TileAvatar
        :id="meta?.member.avatar ?? undefined"
        :size="40"
      />
      <div class="min-w-0 flex-1 basis-40">
        <h2 class="truncate text-xl font-bold">
          {{ meta?.member.nickname ?? 'Memuat…' }}
        </h2>
        <p
          v-if="meta"
          class="num text-sm text-ink/70"
        >
          {{ meta.total.toLocaleString('id-ID') }} hand, total <b :class="tone(meta.points)">{{ fmt(meta.points) }} poin</b>
        </p>
      </div>
      <NuxtLink
        :to="{ path: '/pos/game', query: { tab: 'hand' } }"
        class="btn btn-soft"
      >
        <UIcon
          name="i-lucide-arrow-left"
          class="size-4 shrink-0"
        /> Ganti member
      </NuxtLink>
    </section>
    <section
      class="mb-4 grid grid-cols-2 gap-3 rounded-2xl bg-white p-4 lg:grid-cols-4"
      aria-label="Saring hand"
    >
      <KitField label="Dari tanggal">
        <input
          v-model="filters.from"
          type="date"
          class="field"
          :max="filters.to || undefined"
        >
      </KitField>
      <KitField label="Sampai tanggal">
        <input
          v-model="filters.to"
          type="date"
          class="field"
          :min="filters.from || undefined"
        >
      </KitField>
      <KitField label="Meja">
        <select
          v-model="filters.table"
          class="field"
        >
          <option value="">
            Semua meja
          </option>
          <option
            v-for="t in tables"
            :key="t.id"
            :value="String(t.id)"
          >
            {{ t.name }}
          </option>
        </select>
      </KitField>
      <KitField label="Status">
        <select
          v-model="filters.status"
          class="field"
        >
          <option value="">
            Semua status
          </option>
          <option value="final">
            Dihitung
          </option>
          <option value="tunda">
            Menunggu cek
          </option>
          <option value="batal">
            Dihapus
          </option>
        </select>
      </KitField>
      <button
        v-if="filtered"
        type="button"
        class="btn btn-soft col-span-2 lg:col-span-4"
        @click="clear"
      >
        Hapus saringan
      </button>
    </section>
    <KitErr :msg="error || err" />
    <KitSkel
      v-if="!rows && !error"
      kind="cards"
      :count="3"
    />
    <KitEmpty v-if="rows && !rows.length">
      {{ filtered ? 'Tidak ada hand yang cocok dengan saringan ini.' : 'Member ini belum punya hand.' }}
    </KitEmpty>
    <ul
      v-if="rows?.length"
      class="space-y-2"
      :class="loading ? 'opacity-60' : ''"
    >
      <li
        v-for="h in rows"
        :key="h.id"
        class="rounded-2xl bg-white p-4"
      >
        <p
          v-for="o in h.own"
          :key="o.seat"
          class="mb-2"
          :class="h.status === 'batal' ? 'opacity-50' : ''"
        >
          <b
            class="num text-2xl"
            :class="o.counted ? tone(o.points) : 'text-ink/60 line-through'"
          >{{ fmt(o.points) }}</b>
          <span
            v-if="o.to"
            class="ml-2 text-sm text-ink/70"
          >Poinnya pindah ke {{ o.to }} yang menggantikan.</span>
          <span
            v-else-if="o.from"
            class="ml-2 text-sm text-ink/70"
          >Melanjutkan kursi {{ o.from }}.</span>
        </p>
        <PosHandCard
          :h="h"
          :seats="h.own.map(o => o.seat)"
          :where="`${h.table_name ?? 'Tanpa meja'}, ${h.rule}`"
        >
          <NuxtLink
            :to="`/pos/game/${h.game_id}`"
            class="btn btn-soft"
          >
            Buka game
          </NuxtLink>
          <button
            v-if="h.status === 'batal'"
            type="button"
            class="btn btn-main"
            :disabled="busy === h.id"
            @click="restore(h)"
          >
            {{ busy === h.id ? 'Memproses…' : 'Pulihkan' }}
          </button>
          <button
            v-else
            type="button"
            class="btn btn-soft text-red-dot"
            @click="remove = h"
          >
            <UIcon
              name="i-lucide-trash-2"
              class="size-4 shrink-0"
            /> Hapus
          </button>
        </PosHandCard>
      </li>
    </ul>
    <KitPager
      v-model="page"
      :meta="meta"
      :busy="loading"
      unit="hand"
    />
    <KitReason
      v-if="remove"
      :title="`Hapus hand #${remove.number}?`"
      text="Skor meja dan peringkat langsung dihitung ulang tanpa hand ini. Bisa dipulihkan lagi dari daftar ini."
      :options="['Salah input', 'Tercatat dua kali', 'Salah pemain']"
      :run="voidHand"
      @close="remove = null"
    />
  </div>
</template>
