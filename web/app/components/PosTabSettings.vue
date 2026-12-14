<script setup lang="ts">
/** Pemilik memilih menu yang tampil di tab bawah kasir. Urutan tab mengikuti urutan dipilih. */
const props = defineProps<{ value: string | undefined }>()
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()
const { staffStatus, loadStaff } = useSession()
const choices = computed(() => TAB_CHOICES.filter(c => !heldPath(c.to, featureList(staffStatus.value?.features_off))))
const picked = ref<string[]>([])
const err = ref('')
const ok = ref('')

watch([() => props.value, choices], ([v]) => {
  picked.value = (v || DEFAULT_TABS).split(',').filter(k => choices.value.some(c => c.key === k))
}, { immediate: true })

function toggle(key: string): void {
  ok.value = ''
  picked.value = picked.value.includes(key) ? picked.value.filter(k => k !== key) : [...picked.value, key]
}

async function save(): Promise<void> {
  err.value = ''
  ok.value = ''
  try {
    await post('/pos/settings', { pos_tabs: picked.value.join(',') })
    ok.value = 'Menu bawah tersimpan.'
    emit('saved')
    await loadStaff()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <KitPanel title="Menu bawah di HP dan tablet">
    <KitErr :msg="err" />
    <KitErr
      :msg="ok"
      ok
    />
    <p class="text-sm mb-3">
      Pilih 1 sampai {{ MAX_TABS }} menu yang paling sering dipakai. Tombol Lainnya selalu ada untuk membuka semua menu.
    </p>
    <div class="flex flex-wrap gap-2">
      <button
        v-for="c in choices"
        :key="c.key"
        type="button"
        class="min-h-11 rounded-full px-4 text-sm font-semibold border-2"
        :class="picked.includes(c.key) ? 'border-felt bg-felt text-tile' : 'border-pos'"
        :aria-pressed="picked.includes(c.key)"
        :disabled="!picked.includes(c.key) && picked.length >= MAX_TABS"
        @click="toggle(c.key)"
      >
        <span
          v-if="picked.includes(c.key)"
          class="num mr-1"
          aria-hidden="true"
        >{{ picked.indexOf(c.key) + 1 }}.</span>{{ c.label }}
      </button>
    </div>
    <p class="text-xs mt-3 text-ink/60">
      Menu uang tidak muncul untuk staf lantai, meski dipilih di sini.
    </p>
    <button
      type="button"
      class="btn btn-main mt-3"
      :disabled="!picked.length"
      @click="save"
    >
      Simpan menu bawah
    </button>
  </KitPanel>
</template>
