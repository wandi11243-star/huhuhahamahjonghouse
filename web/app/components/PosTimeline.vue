<script setup lang="ts">
import { jam } from '~/utils/format'
import type { PlacedSlot, Slot } from '~/utils/timeline'

/** Jadwal satu hari: meja ke bawah, jam ke kanan. Klik kotak kosong untuk reservasi baru, klik blok untuk rinciannya. */
const props = defineProps<{
  day: string
  cutoff: number
  tables: { id: number, name: string, type_name: string | null }[]
  slots: Slot[]
  now: number
}>()
const emit = defineEmits<{ pick: [key: string], create: [table: number | null, at: number] }>()

const PX = 76 // lebar satu jam
const LANE = 50

const range = computed(() => dayWindow(props.day, props.cutoff))
const hours = computed(() => Array.from({ length: 24 }, (_, i) => (props.cutoff + i) % 24))
const nowLeft = computed(() => (props.now >= range.value.from && props.now < range.value.to ? (props.now - range.value.from) / HOUR * PX : null))
const rows = computed(() => {
  const visible = props.slots.filter(s => s.start < range.value.to && s.end > range.value.from)
  const known = new Set(props.tables.map(t => t.id))
  const loose = visible.filter(s => s.table === null || !known.has(s.table))
  return [
    ...(loose.length ? [{ id: null, name: 'Belum ada meja', type_name: 'Pilih mejanya', ...placeSlots(loose) }] : []),
    ...props.tables.map(t => ({ id: t.id, name: t.name, type_name: t.type_name, ...placeSlots(visible.filter(s => s.table === t.id)) })),
  ]
})

const TONE: Record<Slot['kind'], string> = {
  reservasi: 'bg-gold text-ink',
  datang: 'bg-[#d3ebda] text-ink',
  main: 'bg-felt text-tile',
  antrian: 'bg-white text-ink border-2 border-dashed border-felt',
}
const LEGEND: [Slot['kind'], string][] = [['reservasi', 'Reservasi'], ['main', 'Sedang main'], ['datang', 'Sudah datang'], ['antrian', 'Perkiraan antrian']]

function box(s: PlacedSlot): Record<string, string> {
  const left = Math.max(0, (s.start - range.value.from) / HOUR * PX)
  const right = Math.min(24 * PX, (s.end - range.value.from) / HOUR * PX)
  return { left: `${left + 1}px`, width: `${Math.max(26, right - left - 2)}px`, top: `${s.lane * LANE + 4}px`, height: `${LANE - 6}px` }
}
function onEmpty(e: MouseEvent, table: number | null): void {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  emit('create', table, snapTime(range.value.from, (e.clientX - rect.left) / PX))
}

// Saat dibuka atau ganti hari, gulir ke jam sekarang, atau ke reservasi pertama, atau ke jam buka.
const scroller = ref<HTMLElement | null>(null)
let placed = ''
watch([scroller, () => props.day, () => props.slots.length], async () => {
  const key = `${props.day}:${props.slots.length > 0}`
  if (!scroller.value || placed === key) {
    return
  }
  placed = key
  await nextTick()
  const starts = props.slots.filter(s => s.start >= range.value.from && s.start < range.value.to).map(s => (s.start - range.value.from) / HOUR * PX)
  const target = nowLeft.value ?? (starts.length ? Math.min(...starts) : ((11 - props.cutoff + 24) % 24) * PX)
  if (scroller.value) {
    scroller.value.scrollLeft = Math.max(0, target - PX)
  }
}, { immediate: true, flush: 'post' })
</script>

<template>
  <div class="bg-white rounded-2xl overflow-hidden">
    <ul class="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 text-xs">
      <li
        v-for="[k, l] in LEGEND"
        :key="k"
        class="flex items-center gap-1.5"
      >
        <span
          class="size-3.5 rounded"
          :class="TONE[k]"
        /> {{ l }}
      </li>
    </ul>
    <div
      ref="scroller"
      class="scroll-thin overflow-x-auto border-t border-line"
      role="region"
      aria-label="Jadwal meja"
      tabindex="0"
    >
      <div
        class="relative [--name:104px]"
        :style="{ width: `calc(var(--name) + ${24 * PX}px)` }"
      >
        <div class="flex h-9 text-xs font-semibold text-ink/70 border-b border-line">
          <span class="sticky left-0 z-20 w-(--name) shrink-0 bg-white border-r border-line px-3 grid items-center">Meja</span>
          <span
            v-for="(h, i) in hours"
            :key="h"
            class="num shrink-0 self-center pl-1.5"
            :class="h === 0 && i > 0 ? 'text-cinnabar' : ''"
            :style="{ width: `${PX}px` }"
          >{{ String(h).padStart(2, '0') }}.00</span>
        </div>
        <div
          v-for="r in rows"
          :key="r.id ?? 'tanpa'"
          class="flex border-b border-line last:border-b-0"
          :class="r.id === null ? 'bg-gold/10' : ''"
        >
          <div
            class="sticky left-0 z-20 w-(--name) shrink-0 border-r border-line px-3 py-1.5 flex flex-col justify-center"
            :class="r.id === null ? 'bg-[#eef4f0]' : 'bg-white'"
          >
            <b class="text-sm leading-tight">{{ r.name }}</b>
            <span class="text-xs text-ink/70">{{ r.type_name }}</span>
          </div>
          <div
            class="relative shrink-0 cursor-pointer"
            :data-meja="r.name"
            :style="{ width: `${24 * PX}px`, height: `${r.lanes * LANE + 2}px`, backgroundImage: `repeating-linear-gradient(90deg, var(--color-line) 0 1px, transparent 1px ${PX}px)` }"
            @click.self="onEmpty($event, r.id)"
          >
            <button
              v-for="s in r.slots"
              :key="s.key"
              type="button"
              class="absolute rounded-lg px-2 text-left leading-tight overflow-hidden hover:brightness-95"
              :class="TONE[s.kind]"
              :style="box(s)"
              :title="`${jam(s.start)}-${jam(s.end)} ${s.title}, ${s.sub}`"
              @click="emit('pick', s.key)"
            >
              <span class="block truncate text-sm font-bold">{{ s.title }}</span>
              <span class="num block truncate text-xs">{{ jam(s.start) }}, {{ s.sub }}</span>
            </button>
          </div>
        </div>
        <span
          v-if="nowLeft !== null"
          class="absolute z-10 top-9 bottom-0 w-0.5 bg-cinnabar pointer-events-none"
          :style="{ left: `calc(var(--name) + ${nowLeft}px)` }"
        />
      </div>
    </div>
  </div>
</template>
