<script setup lang="ts">
import { COMBO_INFO, HK_COMBO_INFO, RULE_INFO } from '~/utils/combo-info'
import type { ComboInfo } from '~/utils/combo-info'
import { HK_TABLE_NAMES, PAY_DEFAULTS, combosFor, evaluateTiles, hkTable, ruleDef } from '~/utils/mahjong'
import type { HandContext, RuleDef } from '~/utils/mahjong'

/**
 * Panduan aturan main. Dipakai halaman pemain (/aturan), halaman kasir (/pos/aturan), dan tab Aturan di kalkulator.
 * `pos`: tanpa tombol Kembali dan latar sendiri. `embed`: di dalam halaman lain, aturan dipilih induknya lewat `ruleKey`.
 */
const props = defineProps<{ pos?: boolean, embed?: boolean, ruleKey?: string }>()
const flat = computed(() => props.pos || props.embed)
/** Di dalam kalkulator kolomnya sempit: kartu tidak dibagi sebanyak di halaman penuh. */
const cols2 = computed(() => (props.embed ? '' : 'md:grid-cols-2'))
const cols3 = computed(() => (props.embed ? '' : 'lg:grid-cols-3'))

const x = (t: string, n: number): string[] => Array.from({ length: n }, () => t)
// Contoh tangan per kombinasi. Dihitung oleh mesin yang sama dengan meja, jadi totalnya pasti sesuai.
const EX: Record<number, string[][]> = {
  1: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s6', 's7', 's8'], ['s3', 's4', 's5'], ['p5', 'p5']],
  2: [x('m2', 3), x('p5', 3), x('s7', 3), x('m9', 3), ['p3', 'p3']],
  3: [['p1', 'p2', 'p3'], ['p4', 'p5', 'p6'], x('p7', 3), x('dg', 3), ['wn', 'wn']],
  4: [['m1', 'm2', 'm3'], ['m4', 'm5', 'm6'], ['m7', 'm8', 'm9'], x('p5', 3), ['s3', 's3']],
  5: [x('p1', 3), x('s9', 3), x('dg', 3), x('wn', 3), ['ws', 'ws']],
  6: [x('dg', 3), x('dr', 3), ['m1', 'm2', 'm3'], ['s3', 's4', 's5'], ['dw', 'dw']],
  7: [['p1', 'p1'], ['p4', 'p4'], ['s3', 's3'], ['s5', 's5'], ['s7', 's7'], ['dr', 'dr'], ['we', 'we']],
  8: [['s1', 's2', 's3'], ['s2', 's3', 's4'], x('s5', 3), ['s6', 's7', 's8'], ['s9', 's9']],
  9: [x('dg', 3), x('dr', 3), x('dw', 3), ['m1', 'm2', 'm3'], ['s5', 's5']],
  10: [x('dg', 3), x('dw', 3), x('we', 3), x('ws', 3), ['ww', 'ww']],
  11: [x('p1', 3), x('s1', 3), x('s9', 3), x('m9', 3), ['m1', 'm1']],
  12: [x('we', 3), x('ws', 3), x('wn', 3), ['m1', 'm2', 'm3'], ['ww', 'ww']],
  13: [x('we', 3), x('ws', 3), x('ww', 3), x('wn', 3), ['s5', 's5']],
  14: [['p1', 'p9', 's1', 's9', 'm1', 'm1', 'm9'], ['dg', 'dr', 'dw'], ['we', 'ws', 'ww', 'wn']],
  15: [x('m1', 3), ['m2', 'm3', 'm4'], ['m5', 'm6', 'm7'], ['m8', 'm9', 'm9', 'm9'], ['m1']],
  16: [x('m2', 4), x('p5', 4), x('wn', 4), x('dr', 4), ['s3', 's3']],
  17: [['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s6', 's7', 's8'], x('s1', 3), ['s9', 's9']],
  20: [x('dr', 3), ['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s3', 's4', 's5'], ['s9', 's9']],
  21: [x('dw', 3), ['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s3', 's4', 's5'], ['s9', 's9']],
  22: [x('we', 3), ['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s3', 's4', 's5'], ['s9', 's9']],
  24: [['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s6', 's7', 's8'], x('s1', 3), ['s8', 's8']],
  25: [['m1', 'm2', 'm3'], ['p4', 'jk', 'p6'], ['s7', 's8', 's9'], x('p5', 3), ['s3', 's3']],
  27: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s7', 's8', 's9'], x('we', 3), ['jk', 'jk']],
  28: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s7', 's8', 's9'], x('jk', 3), ['s3', 's3']],
  29: [x('jk', 4)],
  30: [['f1']], 31: [['f2']], 32: [['f5', 'f6', 'f7', 'f8']], 33: [['f1', 'f2', 'f3', 'f4']], 34: [['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']],
}
// Contoh tangan untuk kombinasi HK New 18. Kombinasi yang berupa kondisi menang (tarik sendiri, ganti kong, dan sejenisnya) tidak diberi contoh.
const HK_EX: Record<number, string[][]> = {
  101: [['m1', 'm2', 'm3'], ['m4', 'm5', 'm6'], ['p2', 'p3', 'p4'], ['s6', 's7', 's8'], ['p9', 'p9']],
  102: [x('m2', 3), x('p5', 3), x('s7', 3), x('dr', 3), ['s3', 's3']],
  103: [['p1', 'p2', 'p3'], ['p5', 'p6', 'p7'], x('p9', 3), x('dr', 3), ['we', 'we']],
  104: [['s1', 's2', 's3'], ['s4', 's5', 's6'], ['s2', 's3', 's4'], x('s8', 3), ['s9', 's9']],
  105: [['m1', 'm1'], ['m9', 'm9'], ['p1', 'p1'], ['s9', 's9'], ['we', 'we'], ['dr', 'dr'], ['dw', 'dw']],
  106: [x('dr', 3), x('dg', 3), ['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['dw', 'dw']],
  107: [x('dr', 3), x('dg', 3), x('dw', 3), ['s2', 's3', 's4'], ['p5', 'p5']],
  108: [x('we', 3), x('ws', 3), x('ww', 3), ['m4', 'm5', 'm6'], ['wn', 'wn']],
  109: [['m2', 'm2'], ['m5', 'm5'], ['p3', 'p3'], ['p8', 'p8'], ['s4', 's4'], ['s6', 's6'], ['dg', 'dg']],
  110: [['s2', 's3', 's4'], x('s6', 3), x('s8', 3), x('dg', 3), ['s2', 's2']],
  111: [x('dg', 3), x('s1', 3), x('s5', 3), x('s9', 3), ['s7', 's7']],
  112: [x('dr', 3), x('m2', 3), x('m6', 3), x('m8', 3), ['m4', 'm4']],
  113: [x('dw', 3), x('p1', 3), x('p4', 3), x('p7', 3), ['p9', 'p9']],
  114: [x('we', 3), x('ws', 3), x('dr', 3), x('dg', 3), ['wn', 'wn']],
  115: [x('m1', 3), x('m9', 3), x('p1', 3), x('s9', 3), ['p9', 'p9']],
  116: [['m1', 'm1', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm9', 'm9'], ['m5']],
  117: [x('we', 3), x('ws', 3), x('ww', 3), x('wn', 3), ['p2', 'p2']],
  118: [x('m3', 4), x('p6', 4), x('s8', 4), x('dr', 4), ['we', 'we']],
  119: [['m1', 'm9', 'p1', 'p9', 's1', 's9'], ['we', 'ws', 'ww', 'wn'], ['dr', 'dg', 'dw'], ['dr']],
  120: [['m2', 'm3', 'm4'], ['m5', 'm6', 'm7'], ['p3', 'p4', 'p5'], x('s6', 3), ['s8', 's8']],
  121: [['m1', 'm2', 'm3'], ['m7', 'm8', 'm9'], ['s2', 's3', 's4'], x('s6', 3), ['m5', 'm5']],
  122: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s7', 's8', 's9'], x('we', 3), ['p5', 'p5']],
  125: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s7', 's8', 's9'], x('we', 3), ['dr', 'dr']],
  126: [['p3', 'p4', 'p5'], ['p3', 'p4', 'p5'], ['m6', 'm7', 'm8'], x('s2', 3), ['dw', 'dw']],
  127: [x('s5', 3), ['s5', 's6', 's7'], ['m2', 'm3', 'm4'], ['p7', 'p8', 'p9'], ['we', 'we']],
  128: [['m1', 'm2', 'm3'], ['m7', 'm8', 'm9'], ['p4', 'p5', 'p6'], x('s5', 3), ['dg', 'dg']],
  129: [x('p1', 3), x('p9', 3), ['m4', 'm5', 'm6'], ['s2', 's3', 's4'], ['wn', 'wn']],
  132: [x('s4', 3), x('s5', 3), x('s6', 3), ['m1', 'm2', 'm3'], ['p8', 'p8']],
  133: [['p1', 'p2', 'p3'], ['p4', 'p5', 'p6'], ['p7', 'p8', 'p9'], x('m5', 3), ['s2', 's2']],
  134: [['m3', 'm4', 'm5'], ['p3', 'p4', 'p5'], ['s3', 's4', 's5'], x('dr', 3), ['we', 'we']],
  135: [x('m7', 3), x('p7', 3), x('s7', 3), ['m2', 'm3', 'm4'], ['dw', 'dw']],
  136: [x('m2', 3), x('m3', 3), x('m4', 3), x('m5', 3), ['s8', 's8']],
  137: [['m2', 'm3', 'm4'], ['m2', 'm3', 'm4'], ['p6', 'p7', 'p8'], ['p6', 'p7', 'p8'], ['s5', 's5']],
  138: [['m1', 'm2', 'm3'], ['p7', 'p8', 'p9'], x('s9', 3), x('dr', 3), ['we', 'we']],
  139: [['m1', 'm2', 'm3'], ['p7', 'p8', 'p9'], x('s1', 3), x('m9', 3), ['p1', 'p1']],
  141: [x('dr', 3)], 142: [x('dg', 3)], 143: [x('dw', 3)], 144: [x('ws', 3)], 145: [x('we', 3)],
  147: [['f6']], 148: [['f2']], 149: [['f5', 'f6', 'f7', 'f8']], 150: [['f1', 'f2', 'f3', 'f4']],
  151: [['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7']], 152: [['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']],
}
const TARKAM_EX = [x('dr', 3), x('dg', 3), ['m2', 'm3', 'm4'], x('we', 3), ['dw', 'dw']]
const HK_NOTE: Record<number, string> = {
  144: 'Contoh untuk pemain di kursi Selatan.',
  145: 'Contoh di putaran Timur.',
  147: 'Contoh untuk pemain di kursi Selatan (Bunga 2).',
  148: 'Contoh untuk pemain di kursi Selatan (Musim 2).',
}
const CTX: Record<number, HandContext> = {
  17: { selfDrawn: true, concealed: false }, 18: { concealed: true }, 1: { concealed: true }, 7: { concealed: true },
  14: { concealed: true }, 15: { concealed: true }, 19: { selfDrawn: true, concealed: true },
}

const route = useRoute()
const { get } = useApi()
const main = ref('orama108')
const off = ref<string[]>([])
const venue = ref('Huhu Haha')
const key = ref(props.ruleKey || (typeof route.query.r === 'string' ? route.query.r : ''))
watch(() => props.ruleKey, (v) => {
  if (v) {
    key.value = v
  }
})
onMounted(async () => {
  try {
    const r = await get<{ main: string, venue: string, off?: string[] }>('/public/rules')
    main.value = r.main
    off.value = r.off ?? []
    venue.value = r.venue || venue.value
  }
  catch {
    // pakai bawaan
  }
  if (!key.value) {
    key.value = main.value
  }
})

/** Aturan yang dimatikan pemilik tidak ditampilkan, kecuali yang sedang dibuka lewat tautan. */
const { all } = useRules()
/** Aturan bawaan dengan keterangan lengkap, ditambah aturan buatan pemilik (ringkasannya disusun server). */
const list = computed(() => [...RULE_INFO, ...all.value.filter(r => r.custom).map(r => ({ key: r.key, name: r.name, short: r.short ?? '', summary: r.summary ?? '' }))])
const shown = computed(() => list.value.filter(r => !off.value.includes(r.key) || r.key === key.value))
const rule = computed(() => list.value.find(r => r.key === key.value) ?? RULE_INFO[0]!)
/** Aturan lengkap: daftar kombinasi, cara bayar, dan nilai ubahan pemilik. */
const def = computed(() => ruleDef(key.value || main.value))
const mult = computed(() => ({ ...PAY_DEFAULTS[def.value.pay], ...def.value.mult }))
/** Tabel poin HK aturan ini, dan contoh 5 faan dari buangan (dealer tidak ikut). */
const table = computed(() => hkTable(def.value))
const tableName = computed(() => HK_TABLE_NAMES[def.value.table ?? 'half'])
const five = computed(() => table.value[5] ?? 0)
const saldo = computed(() => def.value.pay === 'saldo')
const catalog = computed(() => combosFor(def.value))
/** Ringkasan singkat aturan, sama untuk semua jenis. */
const HOW: Record<RuleDef['combos'], string> = { orama: 'Baca ubin di tangan', hk: 'Pilih kombinasi (faan)', entry: 'Wasit mengisi poin', none: 'Poin tetap' }
const DEALER: Record<RuleDef['dealerStays'], string> = { never: 'Selalu pindah ke kanan', win: 'Tetap bila dealer menang', win_or_draw: 'Tetap bila dealer menang atau seri' }
const facts = computed(() => {
  const d = def.value
  const u = d.combos === 'hk' ? 'faan' : 'poin'
  const out: [string, string][] = [['Cara hitung', HOW[d.combos]]]
  if (d.combos === 'orama' || d.combos === 'hk') {
    out.push(['Minimal menang', d.minFaan > 0 ? `${d.minFaan} ${u}` : 'Tanpa minimal'])
    out.push(['Batas', d.combos === 'hk' ? `${table.value.length - 1} faan` : d.maxFaan > 0 ? `${d.maxFaan} ${u}` : 'Tanpa batas'])
  }
  if ((d.start ?? 0) > 0) {
    out.push(['Saldo awal', `${d.start} tiap pemain`])
  }
  if (d.kong) {
    out.push(['Kong', `buka ${d.kong.terbuka}, tutup ${d.kong.tertutup}${saldo.value ? ' per lawan' : ''}`])
  }
  out.push(['Satu putaran angin', `${d.hands} giliran dealer`])
  out.push(['Dealer', DEALER[d.dealerStays]])
  return out
})
/** Kombinasi satu kelompok dengan nilai aturan ini; yang dimatikan pemilik tidak ditampilkan. */
/** Kata pencarian nama deret. Dicocokkan ke nama Indonesia, Inggris, dan Mandarin. */
const cari = ref('')
const cocok = (c: ComboInfo): boolean => {
  const q = cari.value.trim().toLowerCase()
  return !q || `${c.name} ${c.en} ${c.han}`.toLowerCase().includes(q)
}
const combosIn = (info: ComboInfo[], g: string): ComboInfo[] => info
  .filter(c => c.group === g && catalog.value[c.id] && cocok(c))
  .map(c => ({ ...c, v: catalog.value[c.id]!.v, vj: catalog.value[c.id]!.vj ?? c.vj }))
const groups = [...new Set(COMBO_INFO.map(c => c.group))]
const hkGroups = [...new Set(HK_COMBO_INFO.map(c => c.group))]
const hkName = (id: number): string => HK_COMBO_INFO.find(c => c.id === id)?.name ?? String(id)
const sample = (c: ComboInfo) => {
  const ex = EX[c.id]
  const flat = ex?.flat() ?? []
  if (flat.length < 14) {
    return null
  }
  const r = evaluateTiles(flat, { seatWind: 1, roundWind: 0, rule: def.value, ...(CTX[c.id] ?? {}) })
  return r.ok ? r : null
}
const print = (): void => window.print()
const back = (): void => {
  if (window.history.length > 1) {
    window.history.back()
  }
  else {
    void navigateTo('/')
  }
}
</script>

<template>
  <div
    class="text-ink print:bg-white"
    :class="flat ? '' : 'min-h-screen bg-pos'"
  >
    <div :class="flat ? '' : 'mx-auto max-w-6xl px-4 py-5'">
      <div
        v-if="!props.embed"
        class="flex items-center justify-between gap-3 print:hidden"
      >
        <UButton
          v-if="!props.pos"
          color="neutral"
          variant="soft"
          icon="i-lucide-arrow-left"
          @click="back"
        >
          Kembali
        </UButton>
        <span class="flex-1" />
        <UButton
          v-if="def.combos !== 'none'"
          :to="`/hitung?r=${key}`"
          icon="i-lucide-calculator"
        >
          Kalkulator faan
        </UButton>
        <UButton
          color="neutral"
          variant="soft"
          icon="i-lucide-printer"
          @click="print"
        >
          Cetak
        </UButton>
      </div>
      <div>
        <p
          v-if="!props.embed"
          class="text-sm font-semibold text-felt"
          :class="props.pos ? 'mt-4' : 'mt-6'"
        >
          {{ venue }}
        </p>
        <component
          :is="props.embed ? 'h2' : 'h1'"
          class="mt-1 font-extrabold leading-none"
          :class="props.embed ? 'text-2xl' : props.pos ? 'text-3xl md:text-4xl' : 'text-5xl'"
        >
          Panduan {{ rule.name }}
        </component>
        <p class="mt-3 max-w-2xl">
          {{ rule.summary }}
        </p>
        <dl class="mt-4 grid max-w-2xl gap-2 sm:grid-cols-2">
          <div
            v-for="[label, value] in facts"
            :key="label"
            class="rounded-2xl bg-white px-4 py-2"
          >
            <dt class="text-xs text-ink/60">
              {{ label }}
            </dt>
            <dd class="font-bold">
              {{ value }}
            </dd>
          </div>
        </dl>
        <div
          v-if="!props.embed"
          class="mt-4 flex flex-wrap gap-2 print:hidden"
        >
          <button
            v-for="r in shown"
            :key="r.key"
            class="rounded-full px-4 py-2 text-sm font-semibold"
            :class="r.key === key ? 'bg-felt text-tile' : 'bg-white'"
            @click="key = r.key"
          >
            {{ r.name }}{{ r.key === main ? ' · aturan utama' : '' }}
          </button>
        </div>

        <section
          v-if="def.custom"
          class="mt-8 max-w-3xl rounded-3xl bg-white p-5"
        >
          <h2 class="text-2xl font-extrabold">
            Angka aturan ini
          </h2>
          <ul class="mt-2 list-disc space-y-2 pl-5 text-sm">
            <li v-if="def.pay === 'orama'">
              Menang sendiri: pemenang {{ mult.self }}× poin. Makan buangan: pemenang {{ mult.win }}×, pembuang 0, dua pemain lain {{ mult.other }}×.
            </li>
            <li v-else-if="def.pay === 'hk'">
              Poin HK tabel {{ tableName }}: 3 faan = {{ table[3] }}, 5 faan = {{ table[5] }}, 8 faan = {{ table[8] }}. Tarik sendiri: tiap pemain lain bayar 1×. Makan buangan: pembuang {{ mult.from }}×, dua lainnya 1×. Dealer bayar dan terima {{ mult.dealer }}×.
            </li>
            <li v-else-if="saldo">
              Yang kalah bayar. Tarik sendiri: tiap pemain lain bayar {{ mult.self }}× poin. Makan buangan: pembuang {{ mult.from }}×, dua lainnya {{ mult.other }}×.
            </li>
            <li v-else>
              Poin tetap. Menang sendiri: +{{ mult.self }} dari tiap pemain lain. Makan buangan: pembuang -{{ mult.from }}, dua pemain lain -{{ mult.other }}.
            </li>
            <li v-if="def.combos === 'entry'">
              Wasit mengisi poin tangan pemenang.
            </li>
            <li v-if="(def.start ?? 0) > 0">
              Tiap pemain mulai dengan saldo {{ def.start }}.
            </li>
            <li v-if="def.combos !== 'none'">
              {{ def.minFaan > 0 ? `Minimal ${def.minFaan} ${def.unit ?? 'poin'} untuk menang.` : 'Boleh menang dengan poin berapa pun.' }}{{ def.maxFaan > 0 ? ` Paling banyak ${def.maxFaan} dihitung.` : '' }}
            </li>
            <li v-if="def.kong">
              <template v-if="saldo">
                Kong terbuka: tiap lawan bayar {{ def.kong.terbuka }}. Kong tertutup: tiap lawan bayar {{ def.kong.tertutup }}.
              </template>
              <template v-else>
                Kong terbuka +{{ def.kong.terbuka }} dan kong tertutup +{{ def.kong.tertutup }} langsung ke pemiliknya.
              </template>
            </li>
            <li v-if="def.penalty > 0">
              {{ saldo ? `Penalti: pelaku -${def.penalty * 3}, setiap pemain lain +${def.penalty}.` : `Penalti: setiap pemain lain +${def.penalty}, pelanggar 0.` }}
            </li>
            <li>
              Satu putaran angin {{ def.hands }} {{ def.dealerStays === 'never' ? 'hand. Dealer selalu pindah ke kanan.' : `giliran dealer. Dealer tetap bila ${def.dealerStays === 'win' ? 'dealer menang' : 'dealer menang atau seri'}.` }}
            </li>
          </ul>
        </section>

        <template v-if="def.combos === 'orama'">
          <section
            v-if="!def.custom"
            class="mt-8 grid gap-4"
            :class="cols2"
          >
            <div class="rounded-3xl bg-felt p-5 text-tile">
              <h2 class="text-2xl font-extrabold">
                Konversi poin ke skor
              </h2>
              <table class="mt-3 w-full text-xs sm:text-sm">
                <thead>
                  <tr class="text-left text-tile/70">
                    <th class="py-2 pr-1.5 sm:pr-3">
                      Cara menang
                    </th><th class="px-1.5 sm:px-3 py-2">
                      Pemenang
                    </th><th class="px-1.5 sm:px-3 py-2">
                      Pembuang
                    </th><th class="py-2 pl-1.5 sm:pl-3">
                      Lainnya
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="border-t border-tile/15">
                    <td class="py-3 pr-1.5 sm:pr-3">
                      Menang sendiri 自摸
                    </td><td class="px-1.5 sm:px-3 py-3 font-bold">
                      8× poin
                    </td><td class="px-1.5 sm:px-3 py-3">
                      -
                    </td><td class="py-3 pl-1.5 sm:pl-3">
                      0
                    </td>
                  </tr>
                  <tr class="border-t border-tile/15">
                    <td class="py-3 pr-1.5 sm:pr-3">
                      Makan buangan 胡
                    </td><td class="px-1.5 sm:px-3 py-3 font-bold">
                      6× poin
                    </td><td class="px-1.5 sm:px-3 py-3">
                      0
                    </td><td class="py-3 pl-1.5 sm:pl-3">
                      1× poin
                    </td>
                  </tr>
                </tbody>
              </table>
              <p class="mt-3 text-sm text-tile/80">
                Skor hanya bertambah, tidak ada yang berkurang. {{ key === 'orama108' ? 'Minimal 5 poin untuk menang.' : 'Boleh menang dengan poin berapa pun.' }} Semua poin kombinasi dijumlah tanpa batas.
              </p>
            </div>
            <div class="rounded-3xl bg-white p-5">
              <h2 class="text-2xl font-extrabold">
                Aturan rumah
              </h2>
              <ul class="mt-2 list-disc space-y-2 pl-5 text-sm">
                <li>Kong terbuka +3 dan kong tertutup +6 langsung ke pemiliknya, siapa pun yang menang, juga saat seri.</li>
                <li>Salah hu, salah chi, pong, kong, atau membuka dinding: setiap pemain lain +5, pelanggar 0 dan tidak boleh menang di hand itu.</li>
                <li>Satu putaran angin 4 giliran dealer: putaran Timur, lalu Selatan, Barat, dan Utara. {{ def.dealerStays === 'never' ? 'Dealer selalu pindah ke pemain di kanannya, juga saat dealer menang atau seri.' : `Dealer tetap bila ${def.dealerStays === 'win' ? 'dealer menang; kalau pemain lain menang atau seri' : 'dealer menang atau seri; kalau pemain lain menang'}, dealer pindah ke pemain di kanannya.` }}</li>
                <li>Seri berarti skor 0 untuk semua. Kong di hand itu tetap dihitung.</li>
                <li>Joker harus tetap tertutup. Membuang joker, atau chi dan pong dengan joker dari buangan, membuat tangan mati.</li>
                <li>Yang tidak ada di daftar tidak dapat poin.</li>
              </ul>
            </div>
          </section>
          <div class="sticky top-16 z-10 mt-8">
            <UInput
              v-model="cari"
              icon="i-lucide-search"
              size="xl"
              placeholder="Cari nama deret, misalnya: pong, naga, 13"
              aria-label="Cari nama deret"
              class="w-full"
              :ui="{ base: 'rounded-full bg-white shadow-sm' }"
            >
              <template
                v-if="cari"
                #trailing
              >
                <button
                  type="button"
                  class="text-sm font-bold text-ink/60"
                  aria-label="Hapus pencarian"
                  @click="cari = ''"
                >
                  Hapus
                </button>
              </template>
            </UInput>
          </div>
          <p
            v-if="!groups.some(x => combosIn(COMBO_INFO, x).length)"
            class="mt-6 rounded-2xl bg-white p-4 text-center text-sm text-ink/70"
          >
            Tidak ada deret dengan nama "{{ cari }}".
          </p>
          <section
            v-for="g in groups.filter(x => combosIn(COMBO_INFO, x).length)"
            :key="g"
            class="mt-8"
          >
            <h2 class="mb-3 text-2xl font-extrabold">
              {{ g }}
            </h2>
            <div
              class="grid gap-4 sm:grid-cols-2"
              :class="cols3"
            >
              <article
                v-for="c in combosIn(COMBO_INFO, g)"
                :key="c.id"
                class="break-inside-avoid rounded-3xl border-2 border-line bg-white p-4"
              >
                <div class="flex items-start gap-3">
                  <span class="num grid size-8 shrink-0 place-items-center rounded-full bg-pos text-sm font-bold">{{ c.id }}</span>
                  <div class="min-w-0 flex-1">
                    <h3 class="text-lg font-extrabold leading-tight">
                      {{ c.name }}
                    </h3>
                    <p class="text-xs text-ink/60">
                      {{ c.en }} {{ c.han }}
                    </p>
                  </div>
                  <div class="shrink-0 text-right">
                    <template v-if="c.vj">
                      <span class="block rounded-full bg-ink px-2.5 py-0.5 text-sm font-bold text-tile">+{{ c.vj }} <span class="text-[10px] font-normal">dengan joker</span></span>
                      <span class="mt-1 block rounded-full bg-jade/15 px-2.5 py-0.5 text-sm font-bold text-jade">+{{ c.v }} <span class="text-[10px] font-normal">tanpa joker</span></span>
                    </template>
                    <span
                      v-else
                      class="rounded-full bg-ink px-2.5 py-0.5 text-sm font-bold text-tile"
                    >+{{ c.v }}{{ c.per ? ` / ${c.per}` : '' }}</span>
                  </div>
                </div>
                <p class="mt-2 text-sm">
                  {{ c.desc }}
                </p>
                <p
                  v-if="c.x"
                  class="mt-1 text-xs text-ink/60"
                >
                  Tidak digabung dengan no. {{ c.x.join(', ') }}
                </p>
                <div
                  v-if="EX[c.id]"
                  class="mt-3"
                >
                  <TileRow
                    :groups="EX[c.id]"
                    :size="30"
                  />
                </div>
                <p
                  v-if="sample(c)"
                  class="mt-3 rounded-xl bg-pos px-3 py-2 text-sm"
                >
                  <b>Contoh ini: {{ sample(c)!.faan }} poin.</b> <span class="text-ink/70">{{ sample(c)!.lines.map(l => `${l.name} ${l.points}`).join(', ') }}</span>
                </p>
              </article>
            </div>
          </section>
        </template>
        <template v-else-if="def.combos === 'hk'">
          <section
            v-if="!def.custom"
            class="mt-8 grid gap-4"
            :class="cols2"
          >
            <div class="rounded-3xl bg-felt p-5 text-tile">
              <h2 class="text-2xl font-extrabold">
                Faan jadi poin ({{ tableName }})
              </h2>
              <table class="mt-3 w-full text-sm">
                <thead>
                  <tr class="text-left text-tile/70">
                    <th class="py-1">
                      Faan
                    </th><th>Poin</th><th class="pl-4">
                      Faan
                    </th><th>Poin</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="i in 7"
                    :key="i"
                    class="border-t border-tile/15"
                    :class="{ 'opacity-60': i - 1 < 3 }"
                  >
                    <td class="num py-1.5">
                      {{ i - 1 }}
                    </td><td class="num font-bold">
                      {{ table[i - 1] }}
                    </td><td class="num pl-4">
                      {{ i + 6 }}
                    </td><td class="num font-bold">
                      {{ table[i + 6] }}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p class="mt-3 text-sm text-tile/80">
                Minimal 3 faan untuk menang (yang redup belum boleh menang). Lebih dari 13 faan tetap dihitung 13.
              </p>
            </div>
            <div class="rounded-3xl bg-white p-5">
              <h2 class="text-2xl font-extrabold">
                Siapa bayar berapa
              </h2>
              <ul class="mt-2 list-disc space-y-2 pl-5 text-sm">
                <li>Tarik sendiri 自摸: tiap pemain lain bayar 1× poin.</li>
                <li>Makan buangan: yang membuang bayar 2×, dua pemain lain 1×.</li>
                <li>Dealer (Timur) selalu bayar dan terima 2×. Dealer yang membuang bayar 4×.</li>
                <li>Contoh 5 faan ({{ five }} poin) dari buangan, dealer tidak ikut: pemenang +{{ five * 4 }}, pembuang −{{ five * 2 }}, dua lainnya −{{ five }}.</li>
                <li>Satu putaran angin 4 hand. Dealer pindah ke pemain di kanannya setiap hand.</li>
                <li>Bunga dan Musim tidak masuk set. Nilainya ada di kelompok Bunga.</li>
              </ul>
            </div>
          </section>
          <div class="sticky top-16 z-10 mt-8">
            <UInput
              v-model="cari"
              icon="i-lucide-search"
              size="xl"
              placeholder="Cari nama deret, misalnya: pong, naga, 13"
              aria-label="Cari nama deret"
              class="w-full"
              :ui="{ base: 'rounded-full bg-white shadow-sm' }"
            >
              <template
                v-if="cari"
                #trailing
              >
                <button
                  type="button"
                  class="text-sm font-bold text-ink/60"
                  aria-label="Hapus pencarian"
                  @click="cari = ''"
                >
                  Hapus
                </button>
              </template>
            </UInput>
          </div>
          <p
            v-if="!hkGroups.some(x => combosIn(HK_COMBO_INFO, x).length)"
            class="mt-6 rounded-2xl bg-white p-4 text-center text-sm text-ink/70"
          >
            Tidak ada deret dengan nama "{{ cari }}".
          </p>
          <section
            v-for="g in hkGroups.filter(x => combosIn(HK_COMBO_INFO, x).length)"
            :key="g"
            class="mt-8"
          >
            <h2 class="mb-3 text-2xl font-extrabold">
              {{ g }}
            </h2>
            <div
              class="grid gap-4 sm:grid-cols-2"
              :class="cols3"
            >
              <article
                v-for="c in combosIn(HK_COMBO_INFO, g)"
                :key="c.id"
                class="break-inside-avoid rounded-3xl border-2 border-line bg-white p-4"
              >
                <div class="flex items-start gap-3">
                  <div class="min-w-0 flex-1">
                    <h3 class="text-lg font-extrabold leading-tight">
                      {{ c.name }}
                    </h3>
                    <p class="text-xs text-ink/60">
                      {{ c.en }} {{ c.han }}
                    </p>
                  </div>
                  <span class="shrink-0 rounded-full bg-ink px-2.5 py-0.5 text-sm font-bold text-tile">{{ c.v }} faan</span>
                </div>
                <p class="mt-2 text-sm">
                  {{ c.desc }}
                </p>
                <p
                  v-if="c.x"
                  class="mt-1 text-xs text-ink/60"
                >
                  Menggantikan {{ c.x.map(hkName).join(', ') }}
                </p>
                <div
                  v-if="HK_EX[c.id]"
                  class="mt-3"
                >
                  <TileRow
                    :groups="HK_EX[c.id]"
                    :size="30"
                  />
                  <p
                    v-if="HK_NOTE[c.id]"
                    class="mt-1 text-xs text-ink/60"
                  >
                    {{ HK_NOTE[c.id] }}
                  </p>
                </div>
              </article>
            </div>
          </section>
        </template>
        <template v-else-if="key === 'tarkam_letra'">
          <section
            class="mt-8 grid gap-4"
            :class="cols2"
          >
            <div class="rounded-3xl bg-felt p-5 text-tile">
              <h2 class="text-2xl font-extrabold">
                Siapa bayar berapa
              </h2>
              <table class="mt-3 w-full text-sm">
                <thead>
                  <tr class="text-left text-tile/70">
                    <th class="py-1">
                      Kejadian
                    </th><th>Pelaku</th><th>Tiap lawan</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Tarik sendiri
                    </td><td class="font-bold">
                      +3× poin
                    </td><td>−1× poin</td>
                  </tr>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Makan buangan
                    </td><td class="font-bold">
                      +4× poin
                    </td><td>pembuang −2×, lainnya −1×</td>
                  </tr>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Kong tertutup
                    </td><td class="font-bold">
                      +6
                    </td><td>−2</td>
                  </tr>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Kong terbuka
                    </td><td class="font-bold">
                      +3
                    </td><td>−1</td>
                  </tr>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Salah hu
                    </td><td class="font-bold">
                      −15
                    </td><td>+5</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="rounded-3xl bg-white p-5">
              <h2 class="text-2xl font-extrabold">
                Cara main
              </h2>
              <ul class="mt-2 list-disc space-y-2 pl-5 text-sm">
                <li>Tiap pemain mulai dengan saldo 200, jadi total satu meja selalu 800. Kalau totalnya beda, ada yang salah catat.</li>
                <li>Saat ada yang menang, wasit mengetik poin tangan pemenang. Contoh 10 poin dari buangan: pemenang +40, pembuang −20, dua lainnya −10.</li>
                <li>Satu babak 8 game. Dealer pindah ke pemain di kanannya setiap hand.</li>
                <li>Saldo tertinggi di akhir babak menang di meja itu.</li>
                <li>Bunga mengikuti aturan klub.</li>
              </ul>
            </div>
          </section>
          <section class="mt-8">
            <h2 class="mb-3 text-2xl font-extrabold">
              Contoh tangan
            </h2>
            <article class="max-w-xl rounded-3xl border-2 border-line bg-white p-4">
              <div class="flex items-start justify-between gap-3">
                <h3 class="text-lg font-extrabold leading-tight">
                  Tiga Naga kecil
                </h3>
                <span class="shrink-0 rounded-full bg-ink px-2.5 py-0.5 text-sm font-bold text-tile">15 poin</span>
              </div>
              <p class="mt-2 text-sm">
                Pong dua naga dan sepasang naga ketiga, ditambah dua set lain.
              </p>
              <div class="mt-3">
                <TileRow
                  :groups="TARKAM_EX"
                  :size="30"
                />
              </div>
              <p class="mt-3 rounded-xl bg-pos px-3 py-2 text-sm">
                <b>Makan buangan:</b> pemenang +60, pembuang −30, dua lainnya −15. <b>Tarik sendiri:</b> pemenang +45, tiap lawan −15.
              </p>
            </article>
            <p class="mt-2 text-sm text-ink/60">
              Nilai tangan lain mengikuti kesepakatan wasit di meja.
            </p>
          </section>
        </template>
        <section
          v-else-if="!def.custom"
          class="mt-8 max-w-2xl rounded-3xl bg-white p-5"
        >
          <h2 class="text-2xl font-extrabold">
            Cara hitung
          </h2>
          <p class="mt-2">
            {{ rule.summary }}
          </p>
          <p
            v-if="key === 'chicken'"
            class="mt-2 text-sm text-ink/70"
          >
            Bertiga: menang sendiri +12, makan buangan +10. Seri 0. Game Chicken tidak masuk peringkat utama bila aturan utama venue berbeda.
          </p>
        </section>
        <p class="mt-10 text-center text-sm text-ink/60">
          Hanya untuk menghitung skor permainan, bukan taruhan.
        </p>
      </div>
    </div>
  </div>
</template>
