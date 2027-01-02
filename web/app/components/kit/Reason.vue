<script setup lang="ts">
/** Konfirmasi hapus yang meminta alasan. Alasan yang sering dipakai tinggal diketuk. */
const props = withDefaults(defineProps<{ title: string, text?: string, yes?: string, options?: string[], disabled?: boolean, run: (reason: string) => Promise<unknown> }>(), { text: '', yes: 'Hapus', options: () => [], disabled: false })
const emit = defineEmits<{ close: [] }>()
const reason = ref('')
const busy = ref(false)
const err = ref('')

async function save(): Promise<void> {
  if (busy.value) return
  busy.value = true
  err.value = ''
  try {
    await props.run(reason.value.trim())
    emit('close')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <KitModal
    :title="title"
    @close="emit('close')"
  >
    <form
      class="space-y-3"
      @submit.prevent="save"
    >
      <p
        v-if="text"
        class="text-sm"
      >
        {{ text }}
      </p>
      <KitErr :msg="err" />
      <slot />
      <div
        v-if="options.length"
        class="flex flex-wrap gap-2"
      >
        <button
          v-for="o in options"
          :key="o"
          type="button"
          class="btn"
          :class="reason === o ? 'btn-main' : 'btn-soft'"
          @click="reason = o"
        >
          {{ o }}
        </button>
      </div>
      <KitField label="Alasan">
        <input
          v-model="reason"
          class="field"
          maxlength="120"
          placeholder="Tulis alasannya"
        >
      </KitField>
      <button
        type="submit"
        class="btn btn-red w-full"
        :disabled="busy || disabled || reason.trim().length < 3"
      >
        {{ busy ? 'Memproses…' : yes }}
      </button>
    </form>
  </KitModal>
</template>
