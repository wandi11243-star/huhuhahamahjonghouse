<script setup lang="ts">
withDefaults(defineProps<{ tiles?: string[], groups?: string[][], size?: number }>(), { tiles: () => [], groups: undefined, size: 34 })
</script>

<template>
  <span
    v-if="groups"
    class="inline-flex flex-wrap items-end gap-x-2 gap-y-2"
  >
    <span
      v-for="(g, i) in groups"
      :key="i"
      class="inline-flex max-w-full flex-wrap gap-[2px]"
    >
      <MTile
        v-for="(t, j) in g"
        :key="j"
        :t="t"
        :size="size"
      />
    </span>
  </span>
  <span
    v-else
    class="inline-flex flex-wrap gap-[2px]"
  >
    <MTile
      v-for="(t, i) in tiles"
      :key="i"
      :t="t"
      :size="size"
    />
  </span>
</template>
