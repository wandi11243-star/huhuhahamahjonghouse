<script setup lang="ts">
import type { GameView, HandInput, HandRow } from '~/types/game'

/**
 * Lembar skor ala kertas catatan: satu baris per ronde, tiap pemain punya kolom + dan −, lalu Subtotal dan Total.
 * Hand yang dicatat lewat "Siapa yang menang?" ikut tampil. Baris baru diisi angka langsung (skor ronde), totalnya harus nol.
 */
const props = defineProps<{ game: GameView, hands: HandRow[], canRecord: boolean, busy?: boolean }>()
const emit = defineEmits<{ hand: [input: HandInput] }>()

const seats = computed(() => [...props.game.seats].sort((a, b) => a.seat - b.seat))
/** Ronde dari yang paling lama ke yang terbaru, seperti urutan di kertas. */
const rows = computed(() => [...props.hands].filter(h => h.scores.some(v => v !== 0) || ['menang', 'seri', 'manual'].includes(h.kind)).reverse())
const plus = (seat: number): number => rows.value.reduce((a, h) => a + Math.max(0, h.scores[seat] ?? 0), 0)
const minus = (seat: number): number => rows.value.reduce((a, h) => a + Math.max(0, -(h.scores[seat] ?? 0)), 0)
const total = (seat: number): number => plus(seat) - minus(seat)
const num = (n: number): string => n.toLocaleString('id-ID')

/** Isian ronde baru: tiap pemain angka + atau −. */
const entry = ref(['', '', '', ''])
const sign = ref<Array<1 | -1>>([1, -1, -1, -1])
const value = (i: number): number => (Number(entry.value[i]) || 0) * sign.value[i]!
const sum = computed(() => [0, 1, 2, 3].reduce((a, i) => a + value(i), 0))
const filled = computed(() => entry.value.some(x => x !== ''))

function flip(i: number): void {
  sign.value[i] = sign.value[i] === 1 ? -1 : 1
}
/** Isi otomatis pemain terakhir yang masih kosong supaya totalnya nol. */
function balance(): void {
  const empty = entry.value.findIndex(x => x === '')
  const i = empty === -1 ? 3 : empty
  const rest = [0, 1, 2, 3].filter(k => k !== i).reduce((a, k) => a + value(k), 0)
  entry.value[i] = String(Math.abs(rest))
  sign.value[i] = rest > 0 ? -1 : 1
}
function save(): void {
  emit('hand', { kind: 'manual', scores: [0, 1, 2, 3].map(value) })
}
/** Dipanggil halaman setelah ronde tersimpan. */
function reset(): void {
  entry.value = ['', '', '', '']
  sign.value = [1, -1, -1, -1]
}
defineExpose({ reset })
</script>

<template>
  <div>
    <div class="overflow-x-auto rounded-2xl border-2 border-ink/80 bg-white text-ink">
      <table class="num w-full min-w-[340px] border-collapse text-center text-sm [&_td]:px-1.5 [&_th]:px-1.5 sm:[&_td]:px-2 sm:[&_th]:px-2">
        <thead>
          <tr class="bg-[#f2f4f3]">
            <th
              rowspan="2"
              class="w-10 border-r-2 border-b-2 border-ink/80 text-xs"
            >
              Ronde
            </th>
            <th
              v-for="s in seats"
              :key="s.seat"
              colspan="2"
              class="border-r-2 border-b border-ink/80 py-2 last:border-r-0"
            >
              <span class="block truncate font-bold">{{ s.name }}</span>
            </th>
          </tr>
          <tr class="bg-[#f2f4f3]">
            <template
              v-for="s in seats"
              :key="s.seat"
            >
              <th class="border-r border-b-2 border-ink/30 border-b-ink/80 py-0.5 text-base">
                +
              </th>
              <th class="border-r-2 border-b-2 border-ink/80 py-0.5 text-base last:border-r-0">
                −
              </th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(h, i) in rows"
            :key="h.id"
            :class="[i % 2 ? 'bg-[#f7f8f8]' : '', h.status === 'tunda' ? 'opacity-60' : '']"
            :title="h.title"
          >
            <th class="border-r-2 border-b border-ink/80 border-b-ink/20 py-2 font-bold">
              {{ i + 1 }}
            </th>
            <template
              v-for="s in seats"
              :key="s.seat"
            >
              <td class="border-r border-b border-ink/20 py-2 font-semibold">
                {{ (h.scores[s.seat] ?? 0) >= 0 ? num(h.scores[s.seat] ?? 0) : '' }}
              </td>
              <td class="border-r-2 border-b border-ink/80 border-b-ink/20 py-2 font-semibold last:border-r-0">
                {{ (h.scores[s.seat] ?? 0) < 0 ? num(-(h.scores[s.seat] ?? 0)) : '' }}
              </td>
            </template>
          </tr>
          <tr v-if="!rows.length">
            <td
              colspan="9"
              class="py-4 text-sm text-ink/60"
            >
              Belum ada ronde.
            </td>
          </tr>
        </tbody>
        <tfoot class="bg-[var(--tema-soft)]">
          <tr>
            <th class="border-t-2 border-r-2 border-ink/80 py-2 text-xs">
              Subtotal
            </th>
            <template
              v-for="s in seats"
              :key="s.seat"
            >
              <td class="border-t-2 border-r border-ink/80 border-r-ink/20 py-2 font-bold">
                {{ num(plus(s.seat)) }}
              </td>
              <td class="border-t-2 border-r-2 border-ink/80 py-2 font-bold last:border-r-0">
                {{ num(minus(s.seat)) }}
              </td>
            </template>
          </tr>
          <tr>
            <th class="border-t border-r-2 border-ink/80 py-2 text-xs">
              Total
            </th>
            <template
              v-for="s in seats"
              :key="s.seat"
            >
              <td class="border-t border-r border-ink/80 border-r-ink/20 py-2 text-base font-extrabold text-jade">
                {{ total(s.seat) >= 0 ? num(total(s.seat)) : '' }}
              </td>
              <td class="border-t border-r-2 border-ink/80 py-2 text-base font-extrabold text-red-dot last:border-r-0">
                {{ total(s.seat) < 0 ? num(-total(s.seat)) : '' }}
              </td>
            </template>
          </tr>
        </tfoot>
      </table>
    </div>

    <form
      v-if="canRecord"
      class="mt-3 panel p-3"
      @submit.prevent="save"
    >
      <p class="font-bold">
        Ronde {{ rows.length + 1 }}
      </p>
      <p class="text-xs text-tile/70">
        Ketuk + atau − untuk menang atau kalah, lalu isi angkanya. Totalnya harus nol.
      </p>
      <div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div
          v-for="(s, i) in seats"
          :key="s.seat"
          class="min-w-0"
        >
          <span class="block truncate text-xs font-semibold">{{ s.name }}</span>
          <div class="mt-1 flex">
            <button
              type="button"
              class="w-11 shrink-0 rounded-l-xl text-xl font-extrabold text-white"
              :class="sign[i] === 1 ? 'bg-jade' : 'bg-red-dot'"
              :aria-label="`${s.name}: ${sign[i] === 1 ? 'tambah' : 'kurang'}, ketuk untuk ganti`"
              @click="flip(i)"
            >
              {{ sign[i] === 1 ? '+' : '−' }}
            </button>
            <input
              v-model="entry[i]"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              class="field num min-w-0 flex-1 rounded-l-none text-right text-lg font-bold"
              :aria-label="`Skor ronde ${s.name}`"
              placeholder="0"
              @input="entry[i] = entry[i]!.replace(/\D/g, '')"
            >
          </div>
        </div>
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <p
          class="num flex-1 text-sm font-semibold"
          :class="sum === 0 ? 'text-jade' : 'text-red-dot'"
          role="status"
        >
          {{ sum === 0 ? 'Seimbang, siap disimpan.' : `Belum seimbang: selisih ${sum > 0 ? '+' : ''}${num(sum)}` }}
        </p>
        <button
          v-if="sum !== 0 && filled"
          type="button"
          class="btn btn-sm btn-line"
          @click="balance"
        >
          Seimbangkan
        </button>
        <button
          type="submit"
          class="btn btn-gold min-h-12"
          :disabled="busy || sum !== 0 || !filled"
        >
          Simpan ronde
        </button>
      </div>
    </form>
  </div>
</template>
