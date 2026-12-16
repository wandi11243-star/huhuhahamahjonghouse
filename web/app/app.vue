<script setup lang="ts">
// Aturan main (termasuk buatan pemilik) dimuat sekali di awal supaya hitungan skor di layar memakai angka server.
useRules()

// Ukuran tulisan pilihan pemain hanya berlaku di halaman pemain, tidak di kasir dan TV.
const route = useRoute()
const { level, apply } = useTextZoom()
watchEffect(() => {
  if (import.meta.client) {
    apply(level.value > 0 && !route.path.startsWith('/pos') && route.path !== '/tv')
  }
})
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator color="#166534" />
    <AppBusy />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
