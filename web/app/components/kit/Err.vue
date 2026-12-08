<script setup lang="ts">
/** Pesan galat merah di atas isi halaman, sama dengan Err versi lama. Kosong = tidak tampil. */
defineProps<{ msg?: string | null, ok?: boolean }>()
</script>

<template>
  <p
    v-if="msg"
    :role="ok ? 'status' : 'alert'"
    class="rounded-lg text-white px-3 py-2 text-sm font-semibold mb-3"
    :class="ok ? 'bg-bamboo' : 'bg-red-dot'"
  >
    {{ msg }}
  </p>
</template>
