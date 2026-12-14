<script setup lang="ts">
definePageMeta({ layout: 'player', middleware: 'member' })

const { get } = useApi()
const none = ref(false)
onMounted(async () => {
  try {
    const c = await get<{ active_table: string | null }>('/member/card')
    if (c.active_table) {
      await navigateTo(`/m/${c.active_table}`, { replace: true })
      return
    }
  }
  catch {
    // ditampilkan sebagai belum duduk
  }
  none.value = true
})
</script>

<template>
  <div class="pt-8">
    <div
      v-if="none"
      class="tile space-y-2 p-5"
    >
      <h2 class="text-2xl font-bold">
        Kamu belum duduk di meja
      </h2>
      <p>Tempel HP ke stiker NFC di meja, atau scan QR di meja, lalu pilih kursi.</p>
      <NuxtLink
        to="/scan"
        class="btn btn-main"
      >
        Scan QR meja
      </NuxtLink>
    </div>
  </div>
</template>
