<script setup lang="ts">
// Aturan main (termasuk buatan pemilik) dimuat sekali di awal supaya hitungan skor di layar memakai angka server.
useRules()

// Ukuran tulisan pilihan pemain hanya berlaku di halaman pemain, tidak di kasir dan TV.
const route = useRoute()
const { level, apply } = useTextZoom()
// Warna tema pilihan pemain juga hanya untuk halaman pemain.
const { tema, apply: applyTema } = useTema()
watchEffect(() => {
  if (import.meta.client) {
    const player = !route.path.startsWith('/pos') && route.path !== '/tv'
    apply(level.value > 0 && player)
    applyTema(Boolean(tema.value) && player)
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
