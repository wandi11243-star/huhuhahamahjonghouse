<script setup lang="ts">
/** Pemilik menahan fitur yang belum dipakai. Menunya hilang dari semua layar, datanya tetap tersimpan. */
const props = defineProps<{ value: string | undefined }>()
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()
const { loadStaff } = useSession()
const off = ref<string[]>([])
const saving = ref(false)
const err = ref('')
const ok = ref('')

watch(() => props.value, (v) => {
  off.value = featureList(v)
}, { immediate: true })

async function toggle(key: string): Promise<void> {
  const next = off.value.includes(key) ? off.value.filter(k => k !== key) : [...off.value, key]
  err.value = ''
  ok.value = ''
  saving.value = true
  try {
    await post('/pos/settings', { features_off: next.join(',') })
    off.value = next
    ok.value = 'Tersimpan. Perangkat lain ikut berubah setelah halamannya dimuat ulang.'
    emit('saved')
    await loadStaff()
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <KitPanel title="Fitur yang dipakai">
    <KitErr :msg="err" />
    <KitErr
      :msg="ok"
      ok
    />
    <p class="text-sm mb-2">
      Matikan fitur yang belum dipakai. Menunya disembunyikan, datanya tidak dihapus.
    </p>
    <ul>
      <li
        v-for="f in FEATURES"
        :key="f.key"
        class="flex items-center justify-between gap-4 border-t border-pos py-3 first:border-0"
      >
        <span class="min-w-0">
          <b class="block text-sm">{{ f.label }}</b>
          <span class="block text-xs text-ink/70">{{ f.note }}</span>
        </span>
        <button
          type="button"
          role="switch"
          class="flex shrink-0 items-center gap-2 text-sm font-semibold min-h-11"
          :aria-checked="!off.includes(f.key)"
          :aria-label="f.label"
          :disabled="saving"
          @click="toggle(f.key)"
        >
          {{ off.includes(f.key) ? 'Mati' : 'Nyala' }}
          <span
            class="flex h-7 w-12 items-center rounded-full p-1"
            :class="off.includes(f.key) ? 'bg-line justify-start' : 'bg-jade justify-end'"
          ><span class="size-5 rounded-full bg-white" /></span>
        </button>
      </li>
    </ul>
  </KitPanel>
</template>
