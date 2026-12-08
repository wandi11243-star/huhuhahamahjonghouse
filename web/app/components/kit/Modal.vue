<script setup lang="ts">
/** Jendela di tengah layar (lembar dari bawah di HP) dengan tombol Tutup, sama dengan Modal versi lama. */
defineProps<{ title: string, wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    emit('close')
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3 print:hidden"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
    >
      <div
        class="scroll-thin bg-white rounded-2xl w-full max-h-[92vh] overflow-y-auto p-5 text-ink"
        :class="wide ? 'max-w-2xl' : 'max-w-md'"
      >
        <div class="flex justify-between items-center gap-3 mb-3">
          <h2 class="text-2xl font-bold">
            {{ title }}
          </h2>
          <button
            type="button"
            class="btn btn-soft"
            @click="emit('close')"
          >
            Tutup
          </button>
        </div>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
