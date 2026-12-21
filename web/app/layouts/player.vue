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
/** Tamu selalu punya tombol masuk di pojok kanan atas, kecuali di halaman masuk itu sendiri. */
const guestBar = computed(() => showNav.value && memberLoaded.value && !member.value && route.path !== '/masuk')
const login = (mode?: 'daftar') => ({ path: '/masuk', query: { ...(mode ? { mode } : {}), ...(route.path === '/' ? {} : { next: route.fullPath }) } })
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
  <div class="theme-light min-h-screen text-tile md:flex print:block print:bg-white">
    <nav
      v-if="showNav"
      class="hidden md:flex md:w-24 lg:w-60 shrink-0 flex-col gap-1 sticky top-0 h-screen overflow-y-auto border-r border-[var(--tema-line)] bg-white px-2 py-4 lg:px-3 print:hidden"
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
        :class="isOn(n.to) ? 'bg-[var(--tema-soft)] text-[var(--tema)] font-bold' : 'text-tile/80 hover:bg-[var(--tema-bg)]'"
        :aria-current="isOn(n.to) ? 'page' : undefined"
      >
        <UIcon
          :name="n.icon"
          class="size-5"
        /> {{ n.label }}
      </NuxtLink>
    </nav>

    <div class="flex-1 min-w-0">
      <!-- Bar atas: logo Huhu Haha, tombol ukuran tulisan, dan tombol masuk untuk tamu. -->
      <header
        v-if="showNav"
        class="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--tema-line)] bg-white/95 px-4 py-2 backdrop-blur md:px-6 print:hidden"
      >
        <NuxtLink
          to="/"
          class="flex min-w-0 items-center gap-2 md:hidden"
        >
          <img
            :src="logo"
            :alt="venue"
            class="h-11 w-auto shrink-0"
          >
          <span class="hidden font-display text-sm font-extrabold leading-tight min-[400px]:block">{{ venue }}</span>
        </NuxtLink>
        <span class="flex-1" />
        <ZoomButtons />
        <nav
          v-if="guestBar"
          class="flex shrink-0 gap-2"
          aria-label="Akun"
        >
          <NuxtLink
            :to="login()"
            class="btn btn-line min-h-10 !px-3 !py-1.5 text-sm"
          >
            Masuk
          </NuxtLink>
          <NuxtLink
            :to="login('daftar')"
            class="btn min-h-10 bg-[var(--tema)] !px-3 !py-1.5 text-sm text-white shadow-[0_3px_0_var(--tema-deep)]"
          >
            Daftar
          </NuxtLink>
        </nav>
      </header>
      <div
        :class="[wide ? 'w-full' : 'mx-auto w-full max-w-md md:max-w-2xl px-4 md:px-6', showNav ? 'pb-24 md:pb-10' : 'pb-10']"
      >
        <slot />
      </div>
    </div>

    <nav
      v-if="showNav"
      class="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--tema-line)] bg-white shadow-[0_-4px_16px_rgb(var(--tema-rgb)/.08)] md:hidden print:hidden"
      style="padding-bottom: env(safe-area-inset-bottom)"
      aria-label="Menu bawah"
    >
      <div class="mx-auto flex max-w-md">
        <NuxtLink
          v-for="n in tabs"
          :key="n.to"
          :to="n.to"
          class="relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold"
          :class="isOn(n.to) ? 'text-[var(--tema)]' : 'text-tile/65'"
          :aria-current="isOn(n.to) ? 'page' : undefined"
        >
          <!-- Scan meja: tombol bulat yang menonjol di tengah. -->
          <span
            v-if="n.to === '/scan'"
            class="-mt-7 grid size-14 place-items-center rounded-2xl border-4 border-white bg-[var(--tema-deep)] text-white shadow-[0_4px_12px_rgb(var(--tema-rgb)/.35)]"
          ><UIcon
            :name="n.icon"
            class="size-7"
          /></span>
          <UIcon
            v-else
            :name="n.icon"
            class="size-5"
          /> {{ n.label }}
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
