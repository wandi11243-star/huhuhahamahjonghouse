<script setup lang="ts">
import type { NavItem } from '~/utils/nav'

/** Pindah antar halaman yang digabung di bawah satu menu samping. */
defineProps<{ item: NavItem }>()
const route = useRoute()
</script>

<template>
  <nav
    class="mb-5 flex flex-wrap gap-1 rounded-2xl bg-felt-deep p-1 print:hidden"
    :aria-label="`Bagian ${item.label}`"
  >
    <NuxtLink
      v-for="p in item.pages"
      :key="p.to"
      :to="p.to"
      class="flex min-h-11 flex-auto items-center justify-center gap-2 rounded-xl px-3 py-2 text-center font-bold sm:flex-none sm:px-5"
      :class="onItem(p, route.path) ? 'bg-tile text-felt' : 'text-tile hover:bg-white/10'"
      :aria-current="onItem(p, route.path) ? 'page' : undefined"
    >
      <UIcon
        :name="p.icon"
        class="size-5 shrink-0"
      />
      {{ p.short ?? p.label }}
      <span
        v-if="p.badge"
        class="num grid h-5 min-w-5 place-items-center rounded-full bg-red-dot px-1.5 text-xs text-white"
      >{{ p.badge }}</span>
    </NuxtLink>
  </nav>
</template>
