<script setup lang="ts">
/** Form angka pengaturan untuk halaman Loyalty dan Pengaturan, sama dengan SettingsForm versi lama. Kolom: [kunci, label, jenis?, petunjuk?]. */
export type SettingField = readonly [string, string, ('rp' | 'num' | 'text')?, string?]

const props = defineProps<{ title: string, fields: readonly SettingField[], s: Record<string, unknown> | null, note?: string }>()
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()
const f = reactive<Record<string, string | number | ''>>({})
const err = ref('')
const ok = ref('')

watch(() => props.s, (s) => {
  if (s) {
    for (const [k] of props.fields) {
      f[k] = (s[k] as string | number | undefined) ?? ''
    }
  }
}, { immediate: true })

async function save(): Promise<void> {
  err.value = ''
  ok.value = ''
  try {
    await post('/pos/settings', { ...f })
    ok.value = 'Tersimpan.'
    emit('saved')
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <KitPanel :title="title">
    <KitErr :msg="err" />
    <KitErr
      :msg="ok"
      ok
    />
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <KitField
        v-for="[k, label, kind, hint] in fields"
        :key="k"
        :label="label"
        :hint="hint"
      >
        <KitMoney
          v-if="kind === 'rp'"
          v-model="(f[k] as number | '')"
          :label="label"
        />
        <input
          v-else-if="kind === 'text'"
          v-model="f[k]"
          class="field w-full"
        >
        <input
          v-else
          v-model="f[k]"
          class="field w-full num"
          inputmode="decimal"
        >
      </KitField>
    </div>
    <p
      v-if="note"
      class="text-xs mt-3"
    >
      {{ note }}
    </p>
    <button
      class="btn btn-main mt-3"
      @click="save"
    >
      Simpan
    </button>
  </KitPanel>
</template>
