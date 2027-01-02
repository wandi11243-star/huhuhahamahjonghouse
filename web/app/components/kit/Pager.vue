<script setup lang="ts">
import type { PageMeta } from '~/composables/useList'

/** Pindah halaman untuk daftar dari server. */
const props = defineProps<{ meta: PageMeta | null, busy?: boolean, unit?: string }>()
const page = defineModel<number>({ required: true })
const from = computed(() => (props.meta && props.meta.total ? (props.meta.page - 1) * props.meta.per_page + 1 : 0))
const to = computed(() => (props.meta ? Math.min(props.meta.total, props.meta.page * props.meta.per_page) : 0))
</script>

<template>
  <nav
    v-if="meta && meta.total > 0"
    class="mt-3 flex flex-wrap items-center justify-between gap-2"
    aria-label="Halaman"
  >
    <p class="num text-sm text-ink/70">
      {{ from }} sampai {{ to }} dari {{ meta.total.toLocaleString('id-ID') }} {{ unit ?? 'baris' }}
    </p>
    <div
      v-if="meta.last_page > 1"
      class="flex items-center gap-2"
    >
      <button
        type="button"
        class="btn btn-soft"
        :disabled="busy || page <= 1"
        @click="page--"
      >
        <UIcon
          name="i-lucide-chevron-left"
          class="size-4 shrink-0"
        /> Sebelumnya
      </button>
      <span class="num text-sm font-semibold">{{ meta.page }}/{{ meta.last_page }}</span>
      <button
        type="button"
        class="btn btn-soft"
        :disabled="busy || page >= meta.last_page"
        @click="page++"
      >
        Berikutnya <UIcon
          name="i-lucide-chevron-right"
          class="size-4 shrink-0"
        />
      </button>
    </div>
  </nav>
</template>
