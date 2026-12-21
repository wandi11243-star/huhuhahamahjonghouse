<script setup lang="ts">
import { WIND_NAMES, capFaan, effectivePicks, evaluateTiles, handScores, jokerText, questionsFor, ruleDef, scoreCombos } from '~/utils/mahjong'
import type { Picks } from '~/utils/mahjong'

/**
 * Kalkulator poin untuk umum. Dihitung di HP memakai mesin yang sama dengan meja,
 * jadi tidak ada yang dikirim ke server dan tidak ada yang tersimpan.
 */
definePageMeta({ layout: 'player' })

/** Aturan yang menyala, termasuk aturan buatan pemilik (kecuali poin tetap). Bawaan: aturan utama venue. */
const { rules: liveRules } = useRules()
const CHOICES = computed(() => liveRules.value.filter(r => r.combos !== 'none').map(r => r.key))
type Choice = string
const route = useRoute()
const fromQuery = typeof route.query.r === 'string' && route.query.r ? route.query.r : undefined
/** Aturan poin tetap tidak punya kalkulator: jatuh ke Poin 108. */
const key = ref<Choice>(fromQuery && ruleDef(fromQuery).combos !== 'none' ? fromQuery : 'orama108')
const rule = computed(() => ruleDef(key.value))
/** Tab halaman: kalkulator atau panduan aturan yang sedang dipilih. */
const tab = ref<'calc' | 'rules'>(route.query.tab === 'aturan' ? 'rules' : 'calc')
// Tautan ke tab Aturan saat halaman ini sudah terbuka (misalnya dari menu) tetap memindah tab.
watch(() => route.query.tab, (t) => {
  tab.value = t === 'aturan' ? 'rules' : 'calc'
})
watch(tab, (t) => {
  if ((route.query.tab === 'aturan') !== (t === 'rules')) {
    void navigateTo({ query: { ...route.query, tab: t === 'rules' ? 'aturan' : undefined } }, { replace: true })
  }
})
/** HK: pilih combo. Orama: baca ubin. Entry (Tarkam): poin tangan diisi langsung. */
const isHk = computed(() => rule.value.combos === 'hk')
const isEntry = computed(() => rule.value.combos === 'entry')
const unit = computed(() => (rule.value.combos === 'hk' ? 'faan' : 'poin'))
/** Pemain sudah memilih aturan sendiri: jawaban server yang datang belakangan tidak boleh menimpanya. */
const picked = ref(false)
function choose(c: Choice): void {
  picked.value = true
  key.value = c
  reset()
}
onMounted(async () => {
  if (fromQuery) {
    return
  }
  try {
    const r = await useApi().get<{ main: string }>('/public/rules')
    if (!picked.value) {
      key.value = r.main || key.value
    }
  }
  catch {
    // pakai bawaan
  }
})

const seatWind = ref(0)
const selfDrawn = ref(false)
const tiles = ref<string[]>([])
/** Ubin pilihan untuk tiap joker; kosong berarti dibaca otomatis. */
const jokerAs = ref<string[]>([])
const answers = ref<Record<string, boolean>>({})

const ctx = computed(() => ({ selfDrawn: selfDrawn.value, seatWind: seatWind.value, roundWind: 0 }))
const result = computed(() => (tiles.value.length
  ? evaluateTiles(tiles.value, { ...ctx.value, jokerAs: jokerAs.value, concealed: !!answers.value.concealed, noFlowers: !!answers.value.noFlowers, rule: rule.value })
  : null))
const questions = computed(() => (result.value?.ok ? questionsFor(tiles.value, ctx.value) : []))
const answered = computed(() => questions.value.every(q => answers.value[q.key] !== undefined))
const scores = computed(() => (result.value?.ok
  ? handScores(rule.value, { winner: 0, from: selfDrawn.value ? null : 1, faan: capFaan(rule.value, result.value.faan) })
  : null))

// HK New 18: combo dipilih, kursi 0 = pemenang, 1 = pembuang, 2 dan 3 = pemain lain.
const picks = ref<Picks>({})
const noJokers = ref(0)
const dealerIs = ref<'winner' | 'from' | 'other'>('other')
const hkLines = computed(() => scoreCombos(effectivePicks(rule.value, picks.value, selfDrawn.value, dealerIs.value === 'winner'), { jokers: noJokers.value, rule: rule.value }))
const hkFaan = computed(() => capFaan(rule.value, hkLines.value.faan))
const hkDealer = computed(() => (dealerIs.value === 'winner' ? 0 : dealerIs.value === 'from' && !selfDrawn.value ? 1 : 2))
const hkScores = computed(() => handScores(rule.value, { winner: 0, from: selfDrawn.value ? null : 1, faan: hkFaan.value, dealer: hkDealer.value }))
const hkPayers = computed(() => [1, 2, 3].map(i => ({
  i,
  label: `${i === 1 && !selfDrawn.value ? 'Pembuang' : 'Pemain lain'}${i === hkDealer.value ? ' (dealer)' : ''}`,
})))
// Tarkam dan aturan isi-poin: poin tangan diketik, kursi 0 = pemenang, 1 = pembuang.
const points = ref<number | null>(null)
const QUICK = [1, 2, 3, 5, 10]
const entryPoints = computed(() => Math.max(0, Math.floor(Number(points.value) || 0)))
const entryScores = computed(() => handScores(rule.value, { winner: 0, from: selfDrawn.value ? null : 1, faan: entryPoints.value }))
const saldoRule = computed(() => rule.value.pay === 'saldo')
const kong = computed(() => ({ tutup: rule.value.kong?.tertutup ?? 0, buka: rule.value.kong?.terbuka ?? 0 }))

watch(selfDrawn, (v) => {
  if (v && dealerIs.value === 'from') {
    dealerIs.value = 'other'
  }
})

const QUESTION_TEXT: Record<string, [string, [string, boolean][]]> = {
  concealed: ['Ada pong, chi, atau kong yang sudah dibuka?', [['Belum, semua di tangan', true], ['Ada yang dibuka', false]]],
  noFlowers: ['Pernah dapat bunga di hand ini?', [['Tidak pernah', true], ['Pernah', false]]],
}

function reset(): void {
  tiles.value = []
  jokerAs.value = []
  answers.value = {}
  picks.value = {}
  points.value = null
}
</script>

<template>
  <div class="pt-5">
    <h1 class="mt-4 font-display text-4xl font-extrabold">
      {{ tab === 'rules' ? 'Aturan main' : 'Kalkulator faan' }}
    </h1>
    <p class="text-sm text-tile/80">
      Aturan {{ rule.name }}{{ isEntry ? ', poin tangan diisi langsung' : rule.minFaan ? `, minimal ${rule.minFaan} ${unit} untuk menang` : ', tanpa minimum' }}.
    </p>
    <div
      class="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-felt-deep p-1"
      role="group"
      aria-label="Tampilan"
    >
      <button
        v-for="[v, label, icon] in ([['calc', 'Kalkulator', 'i-lucide-calculator'], ['rules', 'Aturan', 'i-lucide-book-open']] as const)"
        :key="v"
        type="button"
        class="flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold"
        :class="tab === v ? 'bg-gold text-ink' : 'text-tile/80'"
        :aria-pressed="tab === v"
        @click="tab = v"
      >
        <UIcon
          :name="icon"
          class="size-4"
        />
        {{ label }}
      </button>
    </div>
    <label class="mt-3 block">
      <span class="mb-1 block text-sm font-semibold text-tile/80">Aturan main</span>
      <span class="relative block">
        <select
          :value="key"
          class="min-h-12 w-full appearance-none rounded-xl border-2 border-gold bg-felt-deep py-2 pl-4 pr-10 text-base font-bold text-tile"
          aria-label="Pilih aturan main"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="c in CHOICES"
            :key="c"
            :value="c"
            class="bg-white text-ink"
          >
            {{ ruleDef(c).name }}
          </option>
        </select>
        <UIcon
          name="i-lucide-chevron-down"
          class="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-gold"
        />
      </span>
    </label>

    <div
      v-if="tab === 'rules'"
      class="mt-4 rounded-3xl bg-pos p-4"
    >
      <RuleGuide
        embed
        :rule-key="key"
      />
    </div>

    <template v-else-if="isEntry">
      <div class="mt-4 space-y-5 rounded-3xl bg-white p-4 text-ink">
        <fieldset>
          <legend class="mb-2 font-bold">
            Menang dari mana?
          </legend>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="[v, label] in ([[true, 'Tarik sendiri'], [false, 'Makan buangan']] as const)"
              :key="label"
              type="button"
              class="min-h-11 rounded-xl border-2 text-sm font-semibold"
              :class="selfDrawn === v ? 'border-felt bg-felt/10' : 'border-pos'"
              :aria-pressed="selfDrawn === v"
              @click="selfDrawn = v"
            >
              {{ label }}
            </button>
          </div>
        </fieldset>
        <div>
          <label
            for="calc-points"
            class="mb-2 block font-bold"
          >Poin tangan pemenang</label>
          <input
            id="calc-points"
            v-model.number="points"
            aria-label="Poin tangan pemenang"
            type="number"
            inputmode="numeric"
            min="1"
            max="10000"
            placeholder="Contoh 10"
            class="num min-h-12 w-full rounded-xl border-2 border-pos px-3 text-lg font-bold"
          >
          <div class="mt-2 flex flex-wrap gap-2">
            <button
              v-for="n in QUICK"
              :key="n"
              type="button"
              class="min-h-11 min-w-11 rounded-xl border-2 px-3 text-sm font-semibold"
              :class="entryPoints === n ? 'border-felt bg-felt/10' : 'border-pos'"
              :aria-pressed="entryPoints === n"
              @click="points = n"
            >
              {{ n }}
            </button>
          </div>
        </div>
      </div>
      <section
        class="tile mt-4 p-5"
        aria-live="polite"
      >
        <p
          v-if="!entryPoints"
          class="text-sm"
        >
          Isi poin tangan pemenang. Siapa bayar berapa muncul di sini.
        </p>
        <template v-else>
          <p class="num font-display text-5xl font-extrabold">
            {{ entryPoints }}<span class="text-xl"> poin</span>
          </p>
          <dl class="mt-3 border-t border-line pt-3 text-sm">
            <div class="flex justify-between">
              <dt>Pemenang dapat</dt><dd class="num font-bold">
                {{ fmtPoin(entryScores[0] ?? 0) }}
              </dd>
            </div>
            <div
              v-for="i in [1, 2, 3]"
              :key="i"
              class="flex justify-between"
            >
              <dt>{{ i === 1 && !selfDrawn ? 'Pembuang' : 'Pemain lain' }}</dt><dd class="num font-bold">
                {{ fmtPoin(entryScores[i] ?? 0) }}
              </dd>
            </div>
          </dl>
          <button
            type="button"
            class="btn btn-soft mt-3"
            @click="reset"
          >
            Hitung lagi
          </button>
        </template>
        <ul
          v-if="saldoRule && (rule.kong || rule.penalty)"
          class="mt-3 space-y-1 border-t border-line pt-3 text-sm"
        >
          <li v-if="rule.kong">
            Kong tutup: tiap lawan bayar {{ kong.tutup }} (pemilik +{{ kong.tutup * 3 }}). Kong buka: tiap lawan bayar {{ kong.buka }} (+{{ kong.buka * 3 }}).
          </li>
          <li v-if="rule.penalty">
            Salah hu: pelaku −{{ rule.penalty * 3 }}, tiap lawan +{{ rule.penalty }}.
          </li>
          <li v-if="rule.start">
            Saldo awal {{ rule.start }} tiap pemain, total meja selalu {{ rule.start * 4 }}.
          </li>
        </ul>
      </section>
    </template>

    <template v-else>
      <div class="mt-4 space-y-5 rounded-3xl bg-white p-4 text-ink">
        <fieldset v-if="!isHk">
          <legend class="mb-2 font-bold">
            Angin kursi pemenang
          </legend>
          <div class="grid grid-cols-4 gap-2">
            <button
              v-for="(w, i) in WIND_NAMES"
              :key="w"
              type="button"
              class="min-h-11 rounded-xl border-2 text-sm font-semibold"
              :class="seatWind === i ? 'border-felt bg-felt/10' : 'border-pos'"
              :aria-pressed="seatWind === i"
              @click="seatWind = i"
            >
              {{ w }}
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend class="mb-2 font-bold">
            Menang dari mana?
          </legend>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="[v, label] in ([[true, 'Tarik sendiri'], [false, 'Makan buangan']] as const)"
              :key="label"
              type="button"
              class="min-h-11 rounded-xl border-2 text-sm font-semibold"
              :class="selfDrawn === v ? 'border-felt bg-felt/10' : 'border-pos'"
              :aria-pressed="selfDrawn === v"
              @click="selfDrawn = v"
            >
              {{ label }}
            </button>
          </div>
        </fieldset>
        <template v-if="isHk">
          <fieldset>
            <legend class="mb-2 font-bold">
              Siapa dealer (Timur)?
            </legend>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="[v, label] in ([['winner', 'Pemenang'], ['from', 'Pembuang'], ['other', 'Pemain lain']] as const)"
                :key="v"
                type="button"
                class="min-h-11 rounded-xl border-2 text-sm font-semibold disabled:opacity-40"
                :class="dealerIs === v ? 'border-felt bg-felt/10' : 'border-pos'"
                :aria-pressed="dealerIs === v"
                :disabled="v === 'from' && selfDrawn"
                @click="dealerIs = v"
              >
                {{ label }}
              </button>
            </div>
          </fieldset>
          <div>
            <h2 class="mb-2 font-bold">
              Combo di tangan pemenang
            </h2>
            <ComboPicker
              v-model:picks="picks"
              v-model:jokers="noJokers"
              :self-drawn="selfDrawn"
              :rule="rule"
              :is-dealer="dealerIs === 'winner'"
            />
          </div>
        </template>
        <div v-else>
          <h2 class="mb-2 font-bold">
            Ubin pemenang
          </h2>
          <TilePicker
            v-model="tiles"
            v-model:joker-as="jokerAs"
            sticky-top="calc(3.75rem + 1px)"
          />
        </div>
        <div
          v-for="q in (isHk ? [] : questions)"
          :key="q.key"
        >
          <h2 class="mb-2 font-bold">
            {{ QUESTION_TEXT[q.key]![0] }}
          </h2>
          <div class="grid gap-2">
            <button
              v-for="[label, v] in QUESTION_TEXT[q.key]![1]"
              :key="label"
              type="button"
              class="min-h-11 rounded-xl border-2 px-3 text-left text-sm"
              :class="answers[q.key] === v ? 'border-felt bg-felt/10' : 'border-pos'"
              :aria-pressed="answers[q.key] === v"
              @click="answers = { ...answers, [q.key]: v }"
            >
              {{ label }}
            </button>
          </div>
        </div>
      </div>

      <section
        v-if="isHk"
        class="tile mt-4 p-5"
        aria-live="polite"
      >
        <p class="num font-display text-5xl font-extrabold">
          {{ hkFaan }}<span class="text-xl"> faan</span>
        </p>
        <p
          v-if="hkLines.faan > hkFaan"
          class="text-sm"
        >
          Kalau dijumlah {{ hkLines.faan }}, kena batas 13 faan.
        </p>
        <p
          v-if="hkFaan < rule.minFaan"
          role="alert"
          class="mt-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
        >
          Belum bisa menang, minimal {{ rule.minFaan }} {{ unit }}.
        </p>
        <ul class="mt-3 space-y-1 text-sm">
          <li
            v-for="l in hkLines.lines"
            :key="l.id"
            class="flex justify-between gap-2"
          >
            <span>{{ l.name }}</span><b class="num">{{ l.points }}</b>
          </li>
        </ul>
        <dl
          v-if="hkFaan >= rule.minFaan"
          class="mt-3 border-t border-line pt-3 text-sm"
        >
          <div class="flex justify-between">
            <dt>Pemenang{{ dealerIs === 'winner' ? ' (dealer)' : '' }} dapat</dt><dd class="num font-bold">
              {{ fmtPoin(hkScores[0] ?? 0) }}
            </dd>
          </div>
          <div
            v-for="p in hkPayers"
            :key="p.i"
            class="flex justify-between"
          >
            <dt>{{ p.label }}</dt><dd class="num font-bold">
              {{ fmtPoin(hkScores[p.i] ?? 0) }}
            </dd>
          </div>
        </dl>
        <button
          v-if="Object.keys(picks).length"
          type="button"
          class="btn btn-soft mt-3"
          @click="reset"
        >
          Hitung lagi
        </button>
      </section>
      <section
        v-else
        class="tile mt-4 p-5"
        aria-live="polite"
      >
        <p
          v-if="!result"
          class="text-sm"
        >
          Pilih 14 ubin di atas. Poinnya muncul di sini.
        </p>
        <p
          v-else-if="!result.ok"
          class="font-semibold"
        >
          {{ result.reason }}
        </p>
        <p
          v-else-if="!answered"
          class="font-semibold"
        >
          Jawab pertanyaan di atas untuk melihat poinnya.
        </p>
        <template v-else>
          <p class="num font-display text-5xl font-extrabold">
            {{ result.faan }}<span class="text-xl"> poin</span>
          </p>
          <p
            v-if="result.faan < rule.minFaan"
            role="alert"
            class="mt-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
          >
            Belum bisa menang, minimal {{ rule.minFaan }} poin.
          </p>
          <ul class="mt-3 space-y-1 text-sm">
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
          <p
            v-if="result.jokerAs.length"
            class="mt-2 rounded-xl bg-gold/20 px-3 py-2 text-sm font-semibold"
          >
            {{ jokerText(result.jokerAs) }}
          </p>
          <dl
            v-if="scores && result.faan >= rule.minFaan"
            class="mt-3 border-t border-line pt-3 text-sm"
          >
            <div class="flex justify-between">
              <dt>Pemenang dapat</dt><dd class="num font-bold">
                {{ fmtPoin(scores[0]) }}
              </dd>
            </div>
            <template v-if="!selfDrawn">
              <div class="flex justify-between">
                <dt>Pembuang dapat</dt><dd class="num font-bold">
                  {{ fmtPoin(scores[1]) }}
                </dd>
              </div>
              <div class="flex justify-between">
                <dt>Dua pemain lain, masing-masing</dt><dd class="num font-bold">
                  {{ fmtPoin(scores[2]) }}
                </dd>
              </div>
            </template>
          </dl>
        </template>
        <button
          v-if="tiles.length"
          type="button"
          class="btn btn-soft mt-3"
          @click="reset"
        >
          Hitung lagi
        </button>
      </section>
    </template>

    <p class="mt-4 text-center text-sm text-tile/80">
      Main sungguhan? Scan QR di meja supaya skornya masuk peringkat.
    </p>
  </div>
</template>
