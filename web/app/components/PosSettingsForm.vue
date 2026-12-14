<script setup lang="ts">
/**
 * Kartu pengaturan. Kolom: [kunci, label, jenis?, petunjuk?].
 * Jenis: rp, num, text, switch (langsung tersimpan saat ditekan), { unit } untuk angka bersatuan, { options } untuk pilihan.
 */
export type SettingKind = 'rp' | 'num' | 'text' | 'switch' | { unit: string } | { options: readonly (readonly [string | number, string])[] }
export type SettingField = readonly [string, string, SettingKind?, string?]

const props = defineProps<{ title: string, fields: readonly SettingField[], s: Record<string, unknown> | null, note?: string, icon?: string, tone?: 'green' | 'red' | 'gold' | 'blue' }>()
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()
const f = reactive<Record<string, string | number | ''>>({})
const err = ref('')
const ok = ref('')
const saving = ref(false)

const switches = computed(() => props.fields.filter(x => x[2] === 'switch'))
const inputs = computed(() => props.fields.filter(x => x[2] !== 'switch'))
const unitOf = (kind?: SettingKind): string => (typeof kind === 'object' && 'unit' in kind ? kind.unit : '')
const optionsOf = (kind?: SettingKind) => (typeof kind === 'object' && 'options' in kind ? kind.options : null)
const isNumber = (kind?: SettingKind): boolean => !kind || kind === 'num' || kind === 'rp' || unitOf(kind) !== ''

// Hanya nilai yang berubah di server yang ditimpa, supaya isian yang belum disimpan tidak hilang saat tombol lain ditekan.
watch(() => props.s, (s, old) => {
  if (s) {
    for (const [k] of props.fields) {
      if (!(k in f) || old?.[k] !== s[k]) {
        f[k] = (s[k] as string | number | undefined) ?? ''
      }
    }
  }
}, { immediate: true })

async function send(body: Record<string, string | number>): Promise<boolean> {
  err.value = ''
  ok.value = ''
  saving.value = true
  try {
    await post('/pos/settings', body)
    ok.value = 'Tersimpan.'
    emit('saved')
    return true
  }
  catch (e) {
    err.value = (e as Error).message
    return false
  }
  finally {
    saving.value = false
  }
}

async function toggle(key: string): Promise<void> {
  const next = Number(f[key]) ? 0 : 1
  if (await send({ [key]: next })) {
    f[key] = next
  }
}

async function save(): Promise<void> {
  const body: Record<string, string | number> = {}
  for (const [k, label, kind] of inputs.value) {
    let v = f[k] ?? ''
    if (isNumber(kind)) {
      v = String(v).trim().replace(',', '.')
      if (v === '' || Number.isNaN(Number(v))) {
        ok.value = ''
        err.value = `${label}: isi dengan angka.`
        return
      }
    }
    body[k] = v
  }
  await send(body)
}
</script>

<template>
  <KitPanel
    :title="title"
    :icon="icon"
    :tone="tone"
  >
    <KitErr :msg="err" />
    <KitErr
      :msg="ok"
      ok
    />
    <ul v-if="switches.length">
      <li
        v-for="[k, label, , hint] in switches"
        :key="k"
        class="flex items-center justify-between gap-4 border-t border-line py-3 first:border-0"
      >
        <span class="min-w-0">
          <b class="block">{{ label }}</b>
          <span
            v-if="hint"
            class="block text-sm text-ink/70"
          >{{ hint }}</span>
        </span>
        <KitSwitch
          :on="Number(f[k]) === 1"
          :label="label"
          :disabled="saving"
          @toggle="toggle(k)"
        />
      </li>
    </ul>
    <div
      v-if="inputs.length"
      class="grid grid-cols-1 sm:grid-cols-2 gap-4"
      :class="switches.length ? 'border-t border-line pt-4 mt-1' : ''"
    >
      <KitField
        v-for="[k, label, kind, hint] in inputs"
        :key="k"
        :label="label"
        :hint="hint"
      >
        <KitMoney
          v-if="kind === 'rp'"
          v-model="(f[k] as number | '')"
          :label="label"
        />
        <select
          v-else-if="optionsOf(kind)"
          v-model="f[k]"
          class="field w-full"
        >
          <option
            v-for="[v, t] in optionsOf(kind)"
            :key="v"
            :value="v"
          >
            {{ t }}
          </option>
        </select>
        <input
          v-else-if="kind === 'text'"
          v-model="f[k]"
          class="field w-full"
        >
        <span
          v-else
          class="flex items-center gap-2"
        >
          <input
            v-model="f[k]"
            class="field num w-full"
            inputmode="decimal"
          >
          <span
            v-if="unitOf(kind)"
            class="shrink-0"
          >{{ unitOf(kind) }}</span>
        </span>
      </KitField>
    </div>
    <p
      v-if="note"
      class="text-sm mt-3"
    >
      {{ note }}
    </p>
    <button
      v-if="inputs.length"
      type="button"
      class="btn btn-main mt-4"
      :disabled="saving"
      @click="save"
    >
      Simpan
    </button>
  </KitPanel>
</template>
