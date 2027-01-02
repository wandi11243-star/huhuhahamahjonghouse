<script setup lang="ts">
/** Jalan pintas mengisi nomor WA tetangga. Yang tidak boleh mengubahnya diarahkan ke pemilik. */
defineProps<{ id: number | null }>()
const { ownerCan } = useAccess()
</script>

<template>
  <span class="mt-2 block">
    <NuxtLink
      v-if="id && ownerCan('harga')"
      :to="`/pos/tetangga?ubah=${id}`"
      class="btn btn-sm btn-line bg-white"
    >
      Isi nomor WA
    </NuxtLink>
    <template v-else>Minta pemilik mengisinya di menu Tetangga.</template>
  </span>
</template>
