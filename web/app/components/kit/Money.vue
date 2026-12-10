<script setup lang="ts">
/** Isian rupiah dengan titik ribuan, sama dengan MoneyInput versi lama. Nilai = angka bulat atau ''. */
defineProps<{ label?: string }>()
const model = defineModel<number | ''>({ required: true })
const shown = computed(() => (model.value === 0 ? '0' : model.value ? Number(model.value).toLocaleString('id-ID') : ''))
function onInput(e: Event): void {
  const digits = (e.target as HTMLInputElement).value.replace(/\D/g, '')
  model.value = digits === '' ? '' : Number(digits)
}
</script>

<template>
  <input
    :aria-label="label"
    class="field num w-full"
    inputmode="numeric"
    :value="shown"
    @input="onInput"
  >
</template>
