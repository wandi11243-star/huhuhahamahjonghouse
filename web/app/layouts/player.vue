<script setup lang="ts">
/** Layar pemain dan tamu. HP: tab di bawah. Tablet: kolom ikon di kiri. Desktop: menu samping penuh. */
const route = useRoute()
const { member, memberLoaded, loadMember } = useSession()
const { logo, name: venue } = useVenue()

onMounted(() => {
  if (!memberLoaded.value) {
    void loadMember()
  }
})

const showNav = computed(() => !route.path.startsWith('/k/'))
const wide = computed(() => !!route.meta.wide)
const tabs = computed(() => playerTabs(!!member.value))
const menu = computed(() => playerMenu(!!member.value))
const isOn = (to: string): boolean => {
  if (to === '/') {
    return route.path === '/'
  }
  return route.path.startsWith(to) || (to === '/main' && route.path.startsWith('/m/'))
}
</script>

<template>
  <div class="min-h-screen bg-festive text-tile md:flex print:block print:bg-white">
    <nav
      v-if="showNav"
      class="hidden md:flex md:w-24 lg:w-60 shrink-0 flex-col gap-1 sticky top-0 h-screen overflow-y-auto bg-felt-deep border-r-4 border-cinnabar px-2 py-4 lg:px-3 print:hidden"
      aria-label="Menu samping"
    >
      <NuxtLink
        to="/"
        class="mb-3 flex items-center justify-center gap-3 lg:justify-start lg:px-2"
      >
        <img
          :src="logo"
          alt=""
          class="h-12 w-auto"
        >
        <span class="hidden lg:block font-display font-extrabold leading-tight">{{ venue }}</span>
        <span class="sr-only lg:hidden">Beranda</span>
      </NuxtLink>
      <NuxtLink
        v-for="n in menu"
        :key="n.to"
        :to="n.to"
        class="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-center text-[11px] font-semibold lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm"
        :class="isOn(n.to) ? 'bg-tile text-ink' : 'text-tile/85 hover:bg-white/10'"
        :aria-current="isOn(n.to) ? 'page' : undefined"
      >
        <UIcon
          :name="n.icon"
          class="size-5"
        /> {{ n.label }}
      </NuxtLink>
    </nav>

    <div class="flex-1 min-w-0">
      <div
        :class="[wide ? 'w-full' : 'mx-auto w-full max-w-md md:max-w-2xl px-4 md:px-6', showNav ? 'pb-24 md:pb-10' : 'pb-10']"
      >
        <slot />
      </div>
    </div>

    <nav
      v-if="showNav"
      class="fixed inset-x-0 bottom-0 z-20 bg-felt-deep border-t-4 border-cinnabar md:hidden print:hidden"
      style="padding-bottom: env(safe-area-inset-bottom)"
      aria-label="Menu bawah"
    >
      <div class="mx-auto flex max-w-md">
        <NuxtLink
          v-for="n in tabs"
          :key="n.to"
          :to="n.to"
          class="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold"
          :class="isOn(n.to) ? 'text-gold' : 'text-tile/70'"
          :aria-current="isOn(n.to) ? 'page' : undefined"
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
