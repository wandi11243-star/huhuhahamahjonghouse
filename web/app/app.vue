<script setup lang="ts">
// Aturan main (termasuk buatan pemilik) dimuat sekali di awal supaya hitungan skor di layar memakai angka server.
useRules()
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
