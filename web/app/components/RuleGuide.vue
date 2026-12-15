<script setup lang="ts">
import { COMBO_INFO, HK_COMBO_INFO, RULE_INFO } from '~/utils/combo-info'
import type { ComboInfo } from '~/utils/combo-info'
import { HK_HALF_SPICY, evaluateTiles, isOrama } from '~/utils/mahjong'
import type { HandContext } from '~/utils/mahjong'

/** Panduan aturan main. Dipakai halaman pemain (/aturan) dan halaman kasir (/pos/aturan). `pos`: tanpa tombol Kembali dan latar sendiri. */
const props = defineProps<{ pos?: boolean }>()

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
const CTX: Record<number, HandContext> = {
  17: { selfDrawn: true, concealed: false }, 18: { concealed: true }, 1: { concealed: true }, 7: { concealed: true },
  14: { concealed: true }, 15: { concealed: true }, 19: { selfDrawn: true, concealed: true },
}

const route = useRoute()
const { get } = useApi()
const main = ref('orama108')
const off = ref<string[]>([])
const venue = ref('Huhu Haha')
const key = ref(typeof route.query.r === 'string' ? route.query.r : '')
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
const shown = computed(() => RULE_INFO.filter(r => !off.value.includes(r.key) || r.key === key.value))
const rule = computed(() => RULE_INFO.find(r => r.key === key.value) ?? RULE_INFO[0]!)
const groups = [...new Set(COMBO_INFO.map(c => c.group))]
const hkGroups = [...new Set(HK_COMBO_INFO.map(c => c.group))]
const hkName = (id: number): string => HK_COMBO_INFO.find(c => c.id === id)?.name ?? String(id)
const sample = (c: ComboInfo) => {
  const ex = EX[c.id]
  const flat = ex?.flat() ?? []
  if (flat.length < 14) {
    return null
  }
  const r = evaluateTiles(flat, { seatWind: 1, roundWind: 0, ...(CTX[c.id] ?? {}) })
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
    :class="props.pos ? '' : 'min-h-screen bg-pos'"
  >
    <div :class="props.pos ? '' : 'mx-auto max-w-6xl px-4 py-5'">
      <div class="flex items-center justify-between gap-3 print:hidden">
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
          class="text-sm font-semibold text-felt"
          :class="props.pos ? 'mt-4' : 'mt-6'"
        >
          {{ venue }}
        </p>
        <h1
          class="mt-1 font-extrabold leading-none"
          :class="props.pos ? 'text-3xl md:text-4xl' : 'text-5xl'"
        >
          Panduan {{ rule.name }}
        </h1>
        <p class="mt-3 max-w-2xl">
          {{ rule.summary }}
        </p>
        <div class="mt-4 flex flex-wrap gap-2 print:hidden">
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

        <template v-if="isOrama(key)">
          <section class="mt-8 grid gap-4 md:grid-cols-2">
            <div class="rounded-3xl bg-felt p-5 text-tile">
              <h2 class="text-2xl font-extrabold">
                Konversi poin ke skor
              </h2>
              <table class="mt-3 w-full text-sm">
                <thead>
                  <tr class="text-left text-tile/70">
                    <th class="py-1">
                      Cara menang
                    </th><th>Pemenang</th><th>Pembuang</th><th>Lainnya</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Menang sendiri 自摸
                    </td><td class="font-bold">
                      8× poin
                    </td><td>-</td><td>0</td>
                  </tr>
                  <tr class="border-t border-tile/15">
                    <td class="py-2">
                      Makan buangan 胡
                    </td><td class="font-bold">
                      6× poin
                    </td><td>0</td><td>1× poin</td>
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
                <li>Satu putaran angin 4 hand: 4 hand pertama putaran Timur, lalu Selatan, Barat, dan Utara. Dealer selalu pindah ke pemain di kanannya, juga saat dealer menang atau seri.</li>
                <li>Seri berarti skor 0 untuk semua. Kong di hand itu tetap dihitung.</li>
                <li>Joker harus tetap tertutup. Membuang joker, atau chi dan pong dengan joker dari buangan, membuat tangan mati.</li>
                <li>Yang tidak ada di daftar tidak dapat poin.</li>
              </ul>
            </div>
          </section>
          <section
            v-for="g in groups"
            :key="g"
            class="mt-8"
          >
            <h2 class="mb-3 text-2xl font-extrabold">
              {{ g }}
            </h2>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <article
                v-for="c in COMBO_INFO.filter(i => i.group === g)"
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
        <template v-else-if="key === 'hk18'">
          <section class="mt-8 grid gap-4 md:grid-cols-2">
            <div class="rounded-3xl bg-felt p-5 text-tile">
              <h2 class="text-2xl font-extrabold">
                Faan jadi poin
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
                      {{ HK_HALF_SPICY[i - 1] }}
                    </td><td class="num pl-4">
                      {{ i + 6 }}
                    </td><td class="num font-bold">
                      {{ HK_HALF_SPICY[i + 6] }}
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
                <li>Contoh 5 faan (24 poin) dari buangan, dealer tidak ikut: pemenang +96, pembuang −48, dua lainnya −24.</li>
                <li>Satu putaran angin 4 hand. Dealer pindah ke pemain di kanannya setiap hand.</li>
                <li>Bunga dan Musim tidak masuk set. Nilainya ada di kelompok Bunga.</li>
              </ul>
            </div>
          </section>
          <section
            v-for="g in hkGroups"
            :key="g"
            class="mt-8"
          >
            <h2 class="mb-3 text-2xl font-extrabold">
              {{ g }}
            </h2>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <article
                v-for="c in HK_COMBO_INFO.filter(i => i.group === g)"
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
              </article>
            </div>
          </section>
        </template>
        <section
          v-else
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
