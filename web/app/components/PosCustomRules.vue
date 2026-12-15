<script setup lang="ts">
import { COMBO_INFO, HK_COMBO_INFO } from '~/utils/combo-info'
import { PAY_DEFAULTS, RULESETS, type RuleDef } from '~/utils/mahjong'

/**
 * Pemilik membuat aturan main sendiri dari template yang ada: daftar kombinasi, cara bayar, pengali,
 * angka dasar, nilai tiap kombinasi, dan kapan dealer pindah. Server menyimpan dan menghitung ulang semuanya.
 */
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()
const { all, reload } = useRules()

interface Form {
  id: number | null
  name: string
  combos: RuleDef['combos']
  pay: 'orama' | 'hk' | 'chicken'
  mult: Record<string, number>
  min_faan: number
  max_faan: number
  hands: number
  kong_open: number
  kong_closed: number
  penalty: number
  dealer_stays: RuleDef['dealerStays']
  values: Record<number, { v: number, vj?: number }>
  off: number[]
}

const TEMPLATES = ['orama108', 'orama108_pemula', 'hk18', 'chicken'] as const
const COMBO_OPTIONS = [['orama', 'Poin 108 (bisa ketuk ubin)'], ['hk', 'HK New 18'], ['none', 'Tanpa kombinasi (poin tetap)']] as const
const PAY_OPTIONS = [['orama', 'Poin 108: pemenang dapat kelipatan poin'], ['hk', 'HK New 18: tabel setengah pedas'], ['chicken', 'Chicken Hand: poin tetap']] as const
const DEALER_OPTIONS = [['never', 'Selalu pindah tiap hand'], ['win', 'Tetap bila dealer menang'], ['win_or_draw', 'Tetap bila dealer menang atau seri']] as const
const MULT_FIELDS: Record<string, [string, string][]> = {
  orama: [['self', 'Menang sendiri: pemenang ×'], ['win', 'Makan buangan: pemenang ×'], ['other', 'Makan buangan: dua pemain lain ×']],
  hk: [['from', 'Pembuang bayar ×'], ['dealer', 'Dealer bayar dan terima ×']],
  chicken: [['self', 'Menang sendiri: tiap pemain lain bayar'], ['from', 'Makan buangan: pembuang bayar'], ['other', 'Makan buangan: dua pemain lain bayar']],
}

const customs = computed(() => all.value.filter(r => r.custom))
const form = ref<Form | null>(null)
const from = ref<string>('orama108')
const busy = ref(false)
const err = ref('')
const ok = ref('')
/** Saat formulir baru diisi, pilihan cara bayar dan kombinasi tidak boleh mereset angka. */
let filling = false

/** Isi formulir dari aturan yang ada (template bawaan atau aturan buatan yang mau diubah). */
function fill(r: RuleDef, id: number | null, name: string): Form {
  const pay = r.pay === 'manual' ? 'orama' : r.pay
  return {
    id, name, combos: r.combos, pay,
    mult: { ...PAY_DEFAULTS[pay], ...r.mult },
    min_faan: r.minFaan, max_faan: r.maxFaan, hands: r.hands || 4,
    kong_open: r.kong?.terbuka ?? 0, kong_closed: r.kong?.tertutup ?? 0, penalty: r.penalty,
    dealer_stays: r.dealerStays ?? 'never', values: JSON.parse(JSON.stringify(r.values ?? {})), off: [...(r.off ?? [])],
  }
}
function startNew(): void {
  err.value = ''
  ok.value = ''
  filling = true
  form.value = fill(RULESETS[from.value]!, null, '')
  void nextTick(() => (filling = false))
}
function startEdit(r: RuleDef): void {
  err.value = ''
  ok.value = ''
  filling = true
  form.value = fill(r, Number(r.key.slice(1)), r.name)
  void nextTick(() => (filling = false))
}

watch(() => form.value?.pay, (pay, prev) => {
  if (form.value && !filling && pay && prev && pay !== prev) {
    form.value.mult = { ...PAY_DEFAULTS[pay] }
    if (pay === 'hk' && (form.value.max_faan === 0 || form.value.max_faan > 13)) {
      form.value.max_faan = 13
    }
  }
})
watch(() => form.value?.combos, (c, prev) => {
  if (form.value && !filling && c && prev && c !== prev) {
    form.value.values = {}
    form.value.off = []
    if (c === 'none') {
      form.value.pay = 'chicken'
      form.value.min_faan = 0
    }
  }
})

const catalog = computed(() => (form.value?.combos === 'hk' ? HK_COMBO_INFO : form.value?.combos === 'orama' ? COMBO_INFO : []))
const unit = computed(() => (form.value?.combos === 'hk' ? 'faan' : 'poin'))
const valueOf = (id: number, base: number, field: 'v' | 'vj'): number => form.value?.values[id]?.[field] ?? base
function setValue(id: number, field: 'v' | 'vj', raw: string, c: { v: number, vj?: number }): void {
  if (!form.value) {
    return
  }
  const n = Math.max(0, Math.min(500, Math.round(Number(raw) || 0)))
  const cur = form.value.values[id] ?? { v: c.v, ...(c.vj !== undefined ? { vj: c.vj } : {}) }
  form.value.values = { ...form.value.values, [id]: { ...cur, [field]: n } }
}
function toggleCombo(id: number): void {
  if (form.value) {
    form.value.off = form.value.off.includes(id) ? form.value.off.filter(x => x !== id) : [...form.value.off, id]
  }
}

async function save(): Promise<void> {
  if (!form.value) {
    return
  }
  err.value = ''
  busy.value = true
  try {
    await post('/pos/rules', { ...form.value, id: form.value.id ?? undefined })
    ok.value = `Aturan "${form.value.name}" tersimpan. Nyalakan di daftar aturan di atas bila belum muncul.`
    form.value = null
    await reload()
    emit('saved')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = false
  }
}

async function remove(r: RuleDef): Promise<void> {
  if (!window.confirm(`Hapus aturan "${r.name}"? Game lama yang memakai aturan ini tetap tersimpan.`)) {
    return
  }
  err.value = ''
  ok.value = ''
  try {
    await post(`/pos/rules/${r.key.slice(1)}/archive`)
    ok.value = `Aturan "${r.name}" dihapus.`
    await reload()
    emit('saved')
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <KitPanel
    title="Aturan buatan sendiri"
    icon="i-lucide-blocks"
    tone="green"
    class="lg:col-span-2"
  >
    <KitErr :msg="err" />
    <KitErr
      :msg="ok"
      ok
    />
    <p class="text-sm mb-3">
      Susun aturan rumah dari aturan yang sudah ada: pilih daftar kombinasi, cara bayar, lalu ubah angkanya. Aturan baru langsung bisa dipilih di meja dan acara.
    </p>

    <ul
      v-if="customs.length"
      class="mb-3"
    >
      <li
        v-for="r in customs"
        :key="r.key"
        class="flex flex-wrap items-center justify-between gap-3 border-t border-pos py-3 first:border-0"
      >
        <span class="min-w-0 flex-1">
          <b class="block">{{ r.name }}</b>
          <span class="block text-sm text-ink/70">{{ r.summary }}</span>
        </span>
        <span class="flex gap-2">
          <button
            type="button"
            class="btn btn-sm btn-soft"
            @click="startEdit(r)"
          >Ubah</button>
          <button
            type="button"
            class="btn btn-sm btn-danger"
            @click="remove(r)"
          >Hapus</button>
        </span>
      </li>
    </ul>

    <div
      v-if="!form"
      class="flex flex-wrap items-end gap-2"
    >
      <KitField label="Mulai dari aturan">
        <select
          v-model="from"
          class="field"
        >
          <option
            v-for="k in TEMPLATES"
            :key="k"
            :value="k"
          >
            {{ RULESETS[k]?.name }}
          </option>
        </select>
      </KitField>
      <button
        type="button"
        class="btn"
        @click="startNew"
      >
        <UIcon
          name="i-lucide-plus"
          class="size-4"
        /> Buat aturan baru
      </button>
    </div>

    <form
      v-else
      class="space-y-4"
      @submit.prevent="save"
    >
      <h3 class="text-lg font-bold">
        {{ form.id ? `Ubah ${form.name}` : 'Aturan baru' }}
      </h3>
      <KitField label="Nama aturan">
        <input
          v-model="form.name"
          class="field"
          maxlength="40"
          required
          placeholder="Misalnya: Aturan Rumah Huhuhaha"
        >
      </KitField>

      <div class="grid gap-3 sm:grid-cols-2">
        <KitField
          label="Daftar kombinasi"
          hint="Poin tiap bentuk tangan diambil dari daftar ini."
        >
          <select
            v-model="form.combos"
            class="field"
          >
            <option
              v-for="[k, l] in COMBO_OPTIONS"
              :key="k"
              :value="k"
            >
              {{ l }}
            </option>
          </select>
        </KitField>
        <KitField
          label="Cara bayar"
          hint="Siapa dapat dan bayar berapa kali saat ada yang menang."
        >
          <select
            v-model="form.pay"
            class="field"
            :disabled="form.combos === 'none'"
          >
            <option
              v-for="[k, l] in PAY_OPTIONS"
              :key="k"
              :value="k"
            >
              {{ l }}
            </option>
          </select>
        </KitField>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <KitField
          v-for="[k, l] in MULT_FIELDS[form.pay]"
          :key="k"
          :label="l"
        >
          <input
            v-model.number="form.mult[k]"
            type="number"
            min="0"
            max="50"
            class="field num"
          >
        </KitField>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <KitField
          v-if="form.combos !== 'none'"
          :label="`Minimal ${unit} untuk menang`"
          hint="0 = boleh menang dengan berapa pun."
        >
          <input
            v-model.number="form.min_faan"
            type="number"
            min="0"
            max="200"
            class="field num"
          >
        </KitField>
        <KitField
          v-if="form.combos !== 'none'"
          :label="`Paling banyak ${unit} dihitung`"
          :hint="form.pay === 'hk' ? 'Tabel setengah pedas berhenti di 13.' : '0 = tanpa batas.'"
        >
          <input
            v-model.number="form.max_faan"
            type="number"
            min="0"
            max="500"
            class="field num"
          >
        </KitField>
        <KitField
          label="Hand per putaran angin"
          hint="Angin putaran berganti setelah dealer pindah sebanyak ini."
        >
          <input
            v-model.number="form.hands"
            type="number"
            min="1"
            max="16"
            class="field num"
          >
        </KitField>
        <KitField label="Dealer">
          <select
            v-model="form.dealer_stays"
            class="field"
          >
            <option
              v-for="[k, l] in DEALER_OPTIONS"
              :key="k"
              :value="k"
            >
              {{ l }}
            </option>
          </select>
        </KitField>
        <KitField
          label="Kong terbuka"
          hint="0 di kedua kong = kong tidak dapat poin."
        >
          <input
            v-model.number="form.kong_open"
            type="number"
            min="0"
            max="100"
            class="field num"
          >
        </KitField>
        <KitField label="Kong tertutup">
          <input
            v-model.number="form.kong_closed"
            type="number"
            min="0"
            max="100"
            class="field num"
          >
        </KitField>
        <KitField
          label="Penalti: tiap pemain lain dapat"
          hint="0 = tanpa penalti."
        >
          <input
            v-model.number="form.penalty"
            type="number"
            min="0"
            max="100"
            class="field num"
          >
        </KitField>
      </div>

      <details
        v-if="catalog.length"
        class="rounded-xl border border-pos"
      >
        <summary class="cursor-pointer px-3 py-2 font-semibold">
          Nilai tiap kombinasi ({{ catalog.length - form.off.length }} dari {{ catalog.length }} menyala)
        </summary>
        <ul class="divide-y divide-pos">
          <li
            v-for="c in catalog"
            :key="c.id"
            class="flex flex-wrap items-center gap-2 px-3 py-2"
            :class="form.off.includes(c.id) ? 'opacity-50' : ''"
          >
            <span class="min-w-0 flex-1 text-sm"><b>{{ c.name }}</b><span
              v-if="c.per"
              class="text-ink/60"
            > (per {{ typeof c.per === 'string' ? c.per : 'buah' }})</span></span>
            <label class="flex items-center gap-1 text-xs">
              <span>{{ c.vj !== undefined ? 'Tanpa joker' : 'Nilai' }}</span>
              <input
                type="number"
                min="0"
                max="500"
                class="field num !w-20 !py-1"
                :value="valueOf(c.id, c.v, 'v')"
                :aria-label="`Nilai ${c.name}`"
                :disabled="form.off.includes(c.id)"
                @change="setValue(c.id, 'v', ($event.target as HTMLInputElement).value, c)"
              >
            </label>
            <label
              v-if="c.vj !== undefined"
              class="flex items-center gap-1 text-xs"
            >
              <span>Dengan joker</span>
              <input
                type="number"
                min="0"
                max="500"
                class="field num !w-20 !py-1"
                :value="valueOf(c.id, c.vj, 'vj')"
                :aria-label="`Nilai ${c.name} dengan joker`"
                :disabled="form.off.includes(c.id)"
                @change="setValue(c.id, 'vj', ($event.target as HTMLInputElement).value, c)"
              >
            </label>
            <KitSwitch
              :on="!form.off.includes(c.id)"
              :label="`${c.name} dihitung`"
              @toggle="toggleCombo(c.id)"
            />
          </li>
        </ul>
      </details>

      <div class="flex gap-2">
        <button
          type="submit"
          class="btn"
          :disabled="busy"
        >
          Simpan aturan
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          @click="form = null"
        >
          Batal
        </button>
      </div>
    </form>
  </KitPanel>
</template>
