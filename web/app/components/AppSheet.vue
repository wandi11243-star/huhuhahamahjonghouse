<script setup lang="ts">
withDefaults(defineProps<{ title: string, sub?: string, dark?: boolean }>(), { sub: undefined, dark: false })
defineEmits<{ close: [] }>()
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center"
    role="dialog"
    aria-modal="true"
    :aria-label="title"
  >
    <div
      class="flex max-h-[94vh] w-full flex-col rounded-t-3xl sm:max-w-lg sm:rounded-3xl"
      :class="dark ? 'bg-felt-deep text-tile' : 'bg-white text-ink'"
    >
      <div class="px-5 pb-2 pt-3">
        <div class="mx-auto mb-2 h-1.5 w-12 rounded-full bg-current opacity-20 sm:hidden" />
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-2xl font-extrabold leading-tight">
              {{ title }}
            </h2>
            <p
              v-if="sub"
              class="text-sm opacity-75"
            >
              {{ sub }}
            </p>
          </div>
          <button
            aria-label="Tutup"
            class="grid size-10 shrink-0 place-items-center rounded-full bg-current/10"
            @click="$emit('close')"
          >
            <UIcon
              name="i-lucide-x"
              class="size-5"
            />
          </button>
        </div>
      </div>
      <div class="scroll-thin flex-1 overflow-y-auto px-5 pb-4">
        <slot />
      </div>
      <div
        v-if="$slots.footer"
        class="border-t border-current/10 px-5 py-3"
      >
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>
