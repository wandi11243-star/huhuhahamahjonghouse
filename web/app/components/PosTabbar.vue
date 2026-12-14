<script setup lang="ts">
import type { NavItem } from '~/utils/nav'

/** Tab bawah kasir untuk HP dan tablet. Tombol Lainnya membuka seluruh menu. */
const props = defineProps<{ tabs: NavItem[], all: NavItem[] }>()
defineEmits<{ more: [] }>()
const route = useRoute()

const active = (i: NavItem): boolean => (i.exact ? route.path === i.to : route.path.startsWith(i.to))
/** Ada pemberitahuan di menu yang tidak tampil di tab. */
const hidden = computed(() => props.all.some(i => i.badge && !props.tabs.some(t => t.to === i.to)))
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-30 flex bg-felt-deep text-tile border-t-4 border-cinnabar pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    aria-label="Menu bawah"
  >
    <NuxtLink
      v-for="t in tabs"
      :key="t.to"
      :to="t.to"
      class="relative flex flex-1 min-w-0 min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold"
      :class="active(t) ? 'text-gold' : 'text-tile/75'"
      :aria-current="active(t) ? 'page' : undefined"
    >
      <UIcon
        :name="t.icon"
        class="size-5"
      />
      <span class="max-w-full truncate">{{ t.label }}</span>
      <span
        v-if="t.badge"
        class="absolute top-1 left-1/2 ml-2 min-w-5 h-5 px-1 rounded-full text-[11px] font-bold grid place-items-center num"
        :class="t.tone === 'gold' ? 'bg-gold text-ink' : 'bg-red-dot text-white'"
      >{{ t.badge }}</span>
    </NuxtLink>
    <button
      type="button"
      class="relative flex flex-1 min-w-0 min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold text-tile/75"
      @click="$emit('more')"
    >
      <UIcon
        name="i-lucide-menu"
        class="size-5"
      />
      <span>Lainnya</span>
      <span
        v-if="hidden"
        class="absolute top-2 left-1/2 ml-2.5 size-2.5 rounded-full bg-gold"
      />
    </button>
  </nav>
</template>
