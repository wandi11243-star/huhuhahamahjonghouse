<script setup lang="ts">
/** Judul halaman kasir, sama dengan versi lama: judul besar, tombol di kanan, keterangan kecil di bawah. */
defineProps<{ sub?: string }>()
</script>

<template>
  <div class="mb-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-3xl font-extrabold">
        <slot />
      </h1>
      <div
        v-if="$slots.right"
        class="flex flex-wrap gap-2 items-center"
      >
        <slot name="right" />
      </div>
    </div>
    <div
      v-if="$slots.sub"
      class="text-sm mt-1"
    >
      <slot name="sub" />
    </div>
    <p
      v-else-if="sub"
      class="text-sm mt-1"
    >
      {{ sub }}
    </p>
  </div>
</template>
