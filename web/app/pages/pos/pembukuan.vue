<script setup lang="ts">
/** Alamat lama. Pembukuan sekarang bagian dari Laporan & keuangan. */
definePageMeta({ layout: 'pos', middleware: ['staff', () => {
  const { staff } = useSession()
  return navigateTo({ path: '/pos/laporan', query: { bagian: staff.value?.role === 'owner' ? 'untung' : 'catat' } }, { replace: true })
}], roles: ['owner', 'kasir'] })
</script>

<template>
  <div />
</template>
