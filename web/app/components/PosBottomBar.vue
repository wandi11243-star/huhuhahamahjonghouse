<script setup lang="ts">
/** Bar jumlah dan tombol utama yang selalu terlihat di HP, tepat di atas menu bawah. */
</script>

<template>
  <div class="lg:hidden print:hidden">
    <div class="h-24" />
    <div class="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 border-t-2 border-line bg-white px-4 py-2.5 shadow-[0_-8px_20px_rgba(0,0,0,.12)]">
      <slot />
    </div>
  </div>
</template>
