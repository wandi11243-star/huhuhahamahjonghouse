<script setup lang="ts">
/** Aturan main sekarang satu halaman dengan kalkulator (tab Aturan). Tautan dan QR lama tetap sampai ke sana. */
definePageMeta({
  middleware: [to => navigateTo({ path: '/hitung', query: { ...to.query, tab: 'aturan' } }, { replace: true })],
})
</script>

<template>
  <div />
</template>
