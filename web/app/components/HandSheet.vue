<script setup lang="ts">
import { PAY_DEFAULTS, capFaan, effectivePicks, evaluateTiles, handScores, instantHand, jokerText, questionsFor, ruleDef, scoreCombos } from '~/utils/mahjong'
import type { ComboScore, Picks } from '~/utils/mahjong'
import type { GameView, HandInput } from '~/types/game'

// Catat hand: pemenang, cara menang, ubin atau kombinasi, pertanyaan yang mengubah skor, hasil.
// Dipakai di HP pemain dan panel staf. Server tetap menghitung ulang semuanya.
const props = defineProps<{ game: GameView }>()
const emit = defineEmits<{ close: [], save: [input: HandInput] }>()

const seats = computed(() => props.game.seats)
const rule = computed(() => props.game.rule)
/** false = halaman isian, true = layar konfirmasi sebelum simpan. */
const confirming = ref(false)
const winner = ref<number | null>(null)
const selfDrawn = ref<boolean | null>(null)
const from = ref<number | null>(null)
/** Aturan lengkap game ini (termasuk aturan buatan pemilik). */
const def = computed(() => ruleDef(props.game.rule.def ?? props.game.ruleset))
/** Selain daftar kombinasi Poin 108, dicatat dengan memilih combo (mesin baca ubin hanya untuk Poin 108). */
const isHk = computed(() => def.value.combos !== 'orama')
/** Poin tangan diketik langsung oleh wasit (Tarkam Letra dan aturan sejenis). */
const isEntry = computed(() => def.value.combos === 'entry')
const points = ref<number | null>(null)
const unit = computed(() => (def.value.combos === 'hk' ? 'faan' : 'poin'))
const mult = computed(() => ({ ...PAY_DEFAULTS[def.value.pay], ...def.value.mult }))
const dealer = computed(() => props.game.position.dealer)
const mode = ref<'tiles' | 'combos'>(isHk.value ? 'combos' : 'tiles')
const tiles = ref<string[]>([])
/** Ubin pilihan untuk tiap joker; kosong berarti dibaca otomatis. */
const jokerAs = ref<string[]>([])
const picks = ref<Picks>({})
const jokers = ref(0)
const instant = ref<string | null>(null)
const answers = ref<Record<string, boolean>>({})
const busy = ref(false)
const err = ref('')

const w = computed(() => seats.value.find(s => s.seat === winner.value))
const ctx = computed(() => ({ selfDrawn: !!selfDrawn.value, seatWind: w.value?.wind ?? 0, roundWind: props.game.position.round_wind }))
const tileResult = computed(() => (tiles.value.length ? evaluateTiles(tiles.value, { ...ctx.value, jokerAs: jokerAs.value, concealed: !!answers.value.concealed, noFlowers: !!answers.value.noFlowers, rule: def.value }) : null))
const questions = computed(() => (tileResult.value?.ok ? questionsFor(tiles.value, ctx.value) : []))
const comboResult = computed(() => scoreCombos(
  effectivePicks(def.value, picks.value, !!selfDrawn.value, winner.value === dealer.value),
  { jokers: jokers.value, rule: def.value },
))
/** Faan yang dipakai untuk skor (HK dipotong di 13). */
const scored = computed(() => (result.value ? capFaan(def.value, result.value.faan) : 0))
const result = computed<ComboScore | null>(() => {
  if (!rule.value.faan) {
    return { faan: 0, lines: [], dropped: [] }
  }
  if (isEntry.value) {
    const p = Math.round(Number(points.value) || 0)
    return p > 0 ? { faan: p, lines: [{ id: 0, name: 'Poin tangan', n: 1, points: p }], dropped: [] } : null
  }
  if (instant.value) {
    return instantHand(instant.value, def.value)
  }
  if (mode.value === 'tiles') {
    return tileResult.value?.ok ? tileResult.value : null
  }
  return comboResult.value
})
const scores = computed(() => (result.value && winner.value !== null
  ? handScores(def.value, { winner: winner.value, from: selfDrawn.value ? null : from.value, faan: scored.value, dealer: dealer.value })
  : null))
const tooLow = computed(() => rule.value.faan && !!result.value && result.value.faan < rule.value.min)
const input = computed<HandInput>(() => ({
  kind: 'menang',
  winner: winner.value,
  from: selfDrawn.value ? null : from.value,
  input: isEntry.value
    ? { mode: 'points', points: Math.round(Number(points.value) || 0) }
    : instant.value
      ? { mode: 'instant', instant: instant.value }
      : mode.value === 'tiles'
        ? { mode: 'tiles', tiles: tiles.value, jokerAs: jokerAs.value, concealed: !!answers.value.concealed, noFlowers: !!answers.value.noFlowers }
        : { mode: 'combos', picks: picks.value, jokers: jokers.value },
}))

const askable = computed(() => mode.value === 'tiles' && !instant.value && questions.value.length > 0)
/** Pemenang dan cara menang sudah lengkap. */
const whoReady = computed(() => winner.value !== null && selfDrawn.value !== null && (selfDrawn.value || from.value !== null))
/** Semua isian lengkap, boleh lanjut ke konfirmasi. */
const canNext = computed(() => {
  if (!whoReady.value) {
    return false
  }
  if (!rule.value.faan) {
    return true
  }
  const handOk = !!result.value && result.value.faan > 0 && (isEntry.value || mode.value !== 'tiles' || !!instant.value || !!tileResult.value?.ok)
  return handOk && (!askable.value || questions.value.every(q => answers.value[q.key] !== undefined))
})
function pickWinner(s: number): void {
  winner.value = s
  if (from.value === s) {
    from.value = null
  }
}
async function save(): Promise<void> {
  busy.value = true
  err.value = ''
  try {
    emit('save', input.value)
  }
  finally {
    busy.value = false
  }
}
function fail(m: string): void {
  err.value = m
}
defineExpose({ fail })

const QUESTION_TEXT: Record<string, [string, [string, boolean][]]> = {
  concealed: ['Ada pong, chi, atau kong yang sudah dibuka di meja?', [['Belum ada, semua masih di tangan', true], ['Ada yang sudah dibuka', false]]],
  noFlowers: ['Pernah dapat bunga di hand ini?', [['Tidak pernah', true], ['Pernah', false]]],
}
</script>

<template>
  <AppSheet
    title="Catat hand"
    :sub="`${game.table?.name || 'Meja'} · Putaran ${game.position.wind_name} · hand ${game.position.number}`"
    @close="emit('close')"
  >
    <button
      v-if="confirming"
      class="mb-3 flex items-center gap-1 text-sm font-semibold"
      @click="confirming = false"
    >
      <UIcon name="i-lucide-arrow-left" /> Ubah isian
    </button>

    <div
      v-if="!confirming"
      class="space-y-5"
    >
      <div class="space-y-4">
        <div>
          <h3 class="mb-2 text-lg font-bold">
            Siapa yang menang?
          </h3>
          <SeatPick
            :seats="seats"
            :value="winner"
            @pick="pickWinner"
          />
        </div>
        <div v-if="winner !== null">
          <h3 class="mb-2 text-lg font-bold">
            {{ w?.name }} menang dari mana?
          </h3>
          <div class="grid grid-cols-2 gap-2">
            <button
              class="rounded-2xl border-2 p-3 text-left"
              :class="selfDrawn === true ? 'border-felt bg-felt/10' : 'border-pos'"
              @click="selfDrawn = true"
            >
              <b>Tarik sendiri</b><span class="block text-xs text-ink/70">Ubin menang dari dinding</span>
            </button>
            <button
              class="rounded-2xl border-2 p-3 text-left"
              :class="selfDrawn === false ? 'border-felt bg-felt/10' : 'border-pos'"
              @click="selfDrawn = false"
            >
              <b>Makan buangan</b><span class="block text-xs text-ink/70">Lalu pilih siapa yang buang</span>
            </button>
          </div>
        </div>
        <div v-if="selfDrawn === false">
          <h3 class="mb-2 text-lg font-bold">
            Siapa yang membuang?
          </h3>
          <SeatPick
            :seats="seats"
            :value="from"
            :exclude="winner"
            @pick="s => from = s"
          />
        </div>
      </div>

      <div
        v-if="isEntry && whoReady"
        class="space-y-2"
      >
        <label
          for="hand-points"
          class="block text-lg font-bold"
        >
          Berapa poin tangan pemenang?
        </label>
        <input
          id="hand-points"
          v-model.number="points"
          aria-label="Poin tangan pemenang"
          type="number"
          inputmode="numeric"
          min="1"
          max="10000"
          class="field num text-2xl"
          placeholder="Misalnya 10"
        >
        <p class="text-sm text-ink/70">
          {{ selfDrawn ? `Tarik sendiri: tiap pemain lain bayar ${mult.self}× poin ini.` : `Makan buangan: pembuang bayar ${mult.from}×, dua lainnya ${mult.other}×.` }}
        </p>
        <p
          v-if="tooLow"
          class="rounded-xl bg-pos p-3 text-sm font-semibold"
        >
          Minimal {{ rule.min }} {{ unit }}
        </p>
      </div>

      <div
        v-else-if="rule.faan && whoReady"
        class="space-y-4"
      >
        <h3 class="text-lg font-bold">
          {{ isHk ? 'Kombinasi apa saja?' : 'Ubin di tangan' }}
        </h3>
        <div
          v-if="selfDrawn && !isHk"
          class="grid grid-cols-2 gap-2"
        >
          <button
            v-for="[k, t] in ([['4joker', '4 Joker'], ['8bunga', '8 Bunga']] as const)"
            :key="k"
            class="rounded-2xl border-2 p-3 text-left"
            :class="instant === k ? 'border-felt bg-felt/10' : 'border-pos'"
            @click="instant = instant === k ? null : k"
          >
            <b>{{ t }}</b><span class="block text-xs text-ink/70">Menang instan, +10</span>
          </button>
        </div>
        <template v-if="!instant">
          <div
            v-if="!isHk"
            class="grid grid-cols-2 gap-1 rounded-full bg-pos p-1"
          >
            <button
              v-for="[k, l] in ([['tiles', 'Ketuk ubin'], ['combos', 'Pilih kombinasi']] as const)"
              :key="k"
              class="rounded-full py-2 font-semibold"
              :class="mode === k ? 'bg-ink text-tile' : ''"
              @click="mode = k"
            >
              {{ l }}
            </button>
          </div>
          <TilePicker
            v-if="mode === 'tiles'"
            v-model="tiles"
            v-model:joker-as="jokerAs"
          />
          <ComboPicker
            v-else
            v-model:picks="picks"
            v-model:jokers="jokers"
            :self-drawn="selfDrawn"
            :rule="def"
            :is-dealer="winner === dealer"
          />
          <p
            v-if="mode === 'combos' && rule.faan"
            class="rounded-xl bg-pos p-3 text-sm font-semibold"
          >
            Total {{ comboResult.faan }} {{ unit }}<template v-if="comboResult.faan > scored">
              , dihitung {{ scored }} (batas)
            </template><template v-if="tooLow">
              , minimal {{ rule.min }}
            </template>
          </p>
          <template v-if="mode === 'tiles' && tileResult">
            <div
              v-if="tileResult.ok"
              class="rounded-2xl bg-felt/10 p-3"
            >
              <p class="mb-1 font-bold">
                Terbaca {{ tileResult.faan }} poin<template v-if="tooLow">
                  , kurang dari {{ rule.min }}
                </template>
              </p>
              <ul class="space-y-1 text-sm">
                <li
                  v-for="l in tileResult.lines"
                  :key="l.id"
                  class="flex justify-between gap-2"
                >
                  <span>{{ l.name }}<template v-if="l.n > 1">
                    ×{{ l.n }}
                  </template></span><b class="num">{{ l.points }}</b>
                </li>
              </ul>
              <p
                v-if="tileResult.jokerAs.length"
                class="mt-2 rounded-xl bg-gold/20 px-3 py-2 text-sm font-semibold"
              >
                {{ jokerText(tileResult.jokerAs) }}
              </p>
            </div>
            <p
              v-else
              class="rounded-xl bg-pos p-3 text-sm"
            >
              {{ tileResult.reason }}
            </p>
          </template>
        </template>
      </div>

      <div
        v-if="rule.faan && whoReady && askable"
        class="space-y-4"
      >
        <p class="text-sm">
          Jawaban di bawah mengubah skor. Yang lain sudah terbaca dari ubin.
        </p>
        <div
          v-for="q in questions"
          :key="q.key"
        >
          <h3 class="mb-2 font-bold">
            {{ QUESTION_TEXT[q.key]![0] }}
          </h3>
          <div class="grid gap-2">
            <button
              v-for="[label, v] in QUESTION_TEXT[q.key]![1]"
              :key="label"
              class="flex items-center justify-between rounded-2xl border-2 p-3 text-left"
              :class="answers[q.key] === v ? 'border-felt bg-felt/10' : 'border-pos'"
              @click="answers = { ...answers, [q.key]: v }"
            >
              <span>{{ label }}</span><b class="num">{{ v ? q.yes : q.no }} poin</b>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="confirming"
      class="space-y-4"
    >
      <p class="text-sm font-semibold">
        Cek lagi sebelum disimpan:
      </p>
      <div class="rounded-2xl bg-felt p-4 text-tile">
        <p class="text-sm opacity-80">
          {{ w?.name }} {{ selfDrawn ? 'tarik sendiri' : `makan buangan ${seats.find(s => s.seat === from)?.name}` }}
        </p>
        <p
          v-if="rule.faan"
          class="num font-display text-5xl font-extrabold"
        >
          {{ scored }}<span class="text-xl"> {{ unit }}</span>
        </p>
        <div
          v-if="mode === 'tiles' && !instant && tiles.length"
          class="mt-2"
        >
          <TileRow
            :tiles="tiles"
            :size="26"
          />
        </div>
      </div>
      <p
        v-if="tooLow"
        role="alert"
        class="rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
      >
        Minimal {{ rule.min }} {{ unit }} untuk menang. Kalau ini salah hu, catat sebagai penalti dari menu Lainnya.
      </p>
      <div v-if="result?.lines?.length">
        <h3 class="mb-1 font-bold">
          Hitungan
        </h3>
        <ul class="space-y-1 text-sm">
          <li
            v-for="l in result.lines"
            :key="l.id"
            class="flex justify-between gap-2"
          >
            <span>{{ l.name }}<template v-if="l.n > 1">
              ×{{ l.n }}
            </template></span><b class="num">{{ l.points }}</b>
          </li>
        </ul>
      </div>
      <div v-if="scores">
        <h3 class="mb-1 font-bold">
          Skor hand ini
        </h3>
        <div class="grid grid-cols-4 gap-1.5">
          <div
            v-for="s in seats"
            :key="s.seat"
            class="rounded-xl p-2 text-center"
            :class="(scores[s.seat] ?? 0) > 0 ? 'bg-jade/15' : (scores[s.seat] ?? 0) < 0 ? 'bg-red-dot/10' : 'bg-pos'"
          >
            <span class="block truncate text-xs">{{ s.name }}</span><b class="num">{{ (scores[s.seat] ?? 0) > 0 ? '+' : '' }}{{ scores[s.seat] }}</b>
          </div>
        </div>
        <p
          v-if="def.pay === 'orama'"
          class="mt-2 text-xs text-ink/60"
        >
          {{ selfDrawn ? `Menang sendiri: pemenang ${mult.self}× poin, pemain lain 0.` : `Makan buangan: pemenang ${mult.win}×, pembuang 0, dua pemain lain ${mult.other}×.` }}
        </p>
        <p
          v-else-if="def.pay === 'hk'"
          class="mt-2 text-xs text-ink/60"
        >
          {{ selfDrawn ? 'Tarik sendiri: tiap pemain lain bayar 1×.' : `Makan buangan: pembuang ${mult.from}×, dua lainnya 1×.` }} Dealer selalu bayar dan terima {{ mult.dealer }}×.
        </p>
        <p
          v-else-if="def.pay === 'saldo'"
          class="mt-2 text-xs text-ink/60"
        >
          {{ selfDrawn ? `Tarik sendiri: tiap pemain lain bayar ${mult.self}× poin.` : `Makan buangan: pembuang ${mult.from}×, dua lainnya ${mult.other}×.` }}
        </p>
      </div>
    </div>

    <template #footer>
      <div class="space-y-2">
        <p
          v-if="err"
          role="alert"
          class="rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
        >
          {{ err }}
        </p>
        <UButton
          v-if="!confirming"
          block
          size="xl"
          :disabled="!canNext"
          @click="confirming = true"
        >
          Lanjut
        </UButton>
        <UButton
          v-else
          block
          size="xl"
          icon="i-lucide-check"
          :disabled="busy || !result || tooLow"
          @click="save"
        >
          Simpan hand
        </UButton>
      </div>
    </template>
  </AppSheet>
</template>
