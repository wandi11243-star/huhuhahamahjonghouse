<script setup lang="ts">
/** Aturan main untuk staf, supaya bisa menjelaskan ke pemain tanpa keluar dari kasir. */
definePageMeta({ layout: 'pos', middleware: 'staff' })
</script>

<template>
  <RuleGuide pos />
</template>
