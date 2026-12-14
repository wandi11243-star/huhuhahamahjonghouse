<script setup lang="ts">
/** Tombol nyala atau mati. Perubahannya diurus pemanggil lewat `toggle`. */
defineProps<{ on: boolean, label: string, disabled?: boolean }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    class="flex shrink-0 items-center gap-2 text-sm font-semibold min-h-11"
    :aria-checked="on"
    :aria-label="label"
    :disabled="disabled"
    @click="$emit('toggle')"
  >
    {{ on ? 'Nyala' : 'Mati' }}
    <span
      class="flex h-7 w-12 items-center rounded-full p-1"
      :class="on ? 'bg-jade justify-end' : 'bg-ink/30 justify-start'"
    ><span class="size-5 rounded-full bg-white" /></span>
  </button>
</template>
