<script setup lang="ts">
import { capFaan, effectivePicks, evaluateTiles, handScores, instantHand, isOrama, jokerText, questionsFor, scoreCombos } from '~/utils/mahjong'
import type { ComboScore, Picks } from '~/utils/mahjong'
import type { GameView, HandInput } from '~/types/game'

// Catat hand: pemenang, cara menang, ubin atau kombinasi, pertanyaan yang mengubah skor, hasil.
// Dipakai di HP pemain dan panel staf. Server tetap menghitung ulang semuanya.
const props = defineProps<{ game: GameView }>()
const emit = defineEmits<{ close: [], save: [input: HandInput] }>()

const seats = computed(() => props.game.seats)
const rule = computed(() => props.game.rule)
const step = ref(1)
const winner = ref<number | null>(null)
const selfDrawn = ref<boolean | null>(null)
const from = ref<number | null>(null)
/** HK New 18 dicatat dengan memilih combo (mesin baca ubin hanya untuk ORAMA). */
const isHk = computed(() => props.game.ruleset === 'hk18')
const unit = computed(() => (isHk.value ? 'faan' : 'poin'))
const dealer = computed(() => props.game.position.dealer)
const mode = ref<'tiles' | 'combos'>(props.game.ruleset === 'hk18' ? 'combos' : 'tiles')
const tiles = ref<string[]>([])
const picks = ref<Picks>({})
const jokers = ref(0)
const instant = ref<string | null>(null)
const answers = ref<Record<string, boolean>>({})
const busy = ref(false)
const err = ref('')

const w = computed(() => seats.value.find(s => s.seat === winner.value))
const ctx = computed(() => ({ selfDrawn: !!selfDrawn.value, seatWind: w.value?.wind ?? 0, roundWind: props.game.position.round_wind }))
const tileResult = computed(() => (tiles.value.length ? evaluateTiles(tiles.value, { ...ctx.value, concealed: !!answers.value.concealed, noFlowers: !!answers.value.noFlowers }) : null))
const questions = computed(() => (tileResult.value?.ok ? questionsFor(tiles.value, ctx.value) : []))
const comboResult = computed(() => scoreCombos(
  effectivePicks(props.game.ruleset, picks.value, !!selfDrawn.value, winner.value === dealer.value),
  { jokers: jokers.value, rule: props.game.ruleset },
))
/** Faan yang dipakai untuk skor (HK dipotong di 13). */
const scored = computed(() => (result.value ? capFaan(props.game.ruleset, result.value.faan) : 0))
const result = computed<ComboScore | null>(() => {
  if (!rule.value.faan) {
    return { faan: 0, lines: [], dropped: [] }
  }
  if (instant.value) {
    return instantHand(instant.value)
  }
  if (mode.value === 'tiles') {
    return tileResult.value?.ok ? tileResult.value : null
  }
  return comboResult.value
})
const scores = computed(() => (result.value && winner.value !== null
  ? handScores(props.game.ruleset, { winner: winner.value, from: selfDrawn.value ? null : from.value, faan: scored.value, dealer: dealer.value })
  : null))
const tooLow = computed(() => rule.value.faan && !!result.value && result.value.faan < rule.value.min)
const input = computed<HandInput>(() => ({
  kind: 'menang',
  winner: winner.value,
  from: selfDrawn.value ? null : from.value,
  input: instant.value
    ? { mode: 'instant', instant: instant.value }
    : mode.value === 'tiles'
      ? { mode: 'tiles', tiles: tiles.value, concealed: !!answers.value.concealed, noFlowers: !!answers.value.noFlowers }
      : { mode: 'combos', picks: picks.value, jokers: jokers.value },
}))

const stepsAll = computed(() => (rule.value.faan ? ['Pemenang', isHk.value ? 'Combo' : 'Ubin', 'Pertanyaan', 'Hasil'] : ['Pemenang', 'Hasil']))
const stepIndex = computed(() => (rule.value.faan ? step.value : step.value === 1 ? 1 : 2))
const askable = computed(() => mode.value === 'tiles' && !instant.value && questions.value.length > 0)
const canNext = computed(() => {
  if (step.value === 1) {
    return winner.value !== null && selfDrawn.value !== null && (selfDrawn.value || from.value !== null)
  }
  if (step.value === 2) {
    return !!result.value && result.value.faan > 0 && (mode.value !== 'tiles' || !!instant.value || !!tileResult.value?.ok)
  }
  if (step.value === 3) {
    return questions.value.every(q => answers.value[q.key] !== undefined)
  }
  return true
})
function pickWinner(s: number): void {
  winner.value = s
  if (from.value === s) {
    from.value = null
  }
}
function back(): void {
  step.value = step.value === 4 ? (!rule.value.faan ? 1 : askable.value ? 3 : 2) : Math.max(1, step.value - 1)
}
function next(): void {
  if (step.value === 1) {
    step.value = rule.value.faan ? 2 : 4
  }
  else if (step.value === 2) {
    step.value = askable.value ? 3 : 4
  }
  else if (step.value === 3) {
    step.value = 4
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
    <ol
      class="mb-4 flex gap-1"
      aria-label="Langkah"
    >
      <li
        v-for="(s, i) in stepsAll"
        :key="s"
        class="flex-1 border-t-4 pt-1 text-xs font-semibold"
        :class="i + 1 <= stepIndex ? 'border-felt' : 'border-pos text-ink/50'"
      >
        {{ i + 1 }}. {{ s }}
      </li>
    </ol>
    <button
      v-if="step > 1"
      class="mb-3 flex items-center gap-1 text-sm font-semibold"
      @click="back"
    >
      <UIcon name="i-lucide-arrow-left" /> Kembali
    </button>

    <div
      v-if="step === 1"
      class="space-y-4"
    >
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
      v-if="step === 2"
      class="space-y-4"
    >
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
        />
        <ComboPicker
          v-else
          v-model:picks="picks"
          v-model:jokers="jokers"
          :self-drawn="selfDrawn"
          :rule="game.ruleset"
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
      v-if="step === 3"
      class="space-y-4"
    >
      <p class="text-sm">
        Jawaban di bawah mengubah skor, jadi kami tanya dulu. Yang lain sudah terbaca dari ubin.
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

    <div
      v-if="step === 4"
      class="space-y-4"
    >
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
          v-if="isOrama(rule.key)"
          class="mt-2 text-xs text-ink/60"
        >
          {{ selfDrawn ? 'Menang sendiri: pemenang 8× poin, pemain lain 0.' : 'Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×.' }}
        </p>
        <p
          v-else-if="isHk"
          class="mt-2 text-xs text-ink/60"
        >
          {{ selfDrawn ? 'Tarik sendiri: tiap pemain lain bayar 1×.' : 'Makan buangan: pembuang 2×, dua lainnya 1×.' }} Dealer selalu bayar dan terima 2×.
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
          v-if="step < 4"
          block
          size="xl"
          :disabled="!canNext"
          @click="next"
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
