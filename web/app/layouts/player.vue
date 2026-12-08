<script setup lang="ts">
const route = useRoute()
const NAV = [
  { to: '/', label: 'Profil', icon: 'i-lucide-user' },
  { to: '/main', label: 'Meja', icon: 'i-lucide-grid-2x2' },
  { to: '/kartu', label: 'Kartu', icon: 'i-lucide-credit-card' },
  { to: '/ranking', label: 'Ranking', icon: 'i-lucide-trophy' },
]
const showNav = computed(() => !['/masuk'].includes(route.path) && !route.path.startsWith('/k/'))
const isOn = (to: string): boolean => route.path === to || (to === '/main' && route.path.startsWith('/m/'))
</script>

<template>
  <div class="min-h-screen bg-festive text-tile">
    <div
      class="mx-auto w-full max-w-md px-4"
      :class="showNav ? 'pb-24' : 'pb-10'"
    >
      <slot />
    </div>
    <nav
      v-if="showNav"
      class="fixed inset-x-0 bottom-0 z-20 bg-felt-deep"
      style="padding-bottom: env(safe-area-inset-bottom)"
    >
      <div class="mx-auto grid max-w-md grid-cols-4">
        <NuxtLink
          v-for="n in NAV"
          :key="n.to"
          :to="n.to"
          class="flex flex-col items-center gap-1 py-2.5 text-xs font-semibold"
          :class="isOn(n.to) ? 'text-gold' : 'text-tile/70'"
        >
          <UIcon
            :name="n.icon"
            class="size-5"
          /> {{ n.label }}
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
