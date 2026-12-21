<script setup lang="ts">
import type { Badges } from '~/types/api'

const route = useRoute()
const { staff, staffStatus, staffLogout } = useSession()
const { data: badges } = usePoll<Badges>('/pos/badges', 8000)
const open = ref(false)
const find = ref(false)
const { name: venueName } = useVenue()

const off = computed(() => featureList(staffStatus.value?.features_off))
const groups = computed(() => (staff.value ? navGroups(staff.value.role, badges.value, off.value, staff.value.perms ?? null) : []))
const tabs = computed(() => bottomTabs(groups.value, staffStatus.value?.tabs))
const current = computed(() => groups.value.flatMap(g => g.items).find(i => onItem(i, route.path)))

/** Halaman ini hanya boleh dilihat oleh peran staf: tombol ubah akan ditolak server. */
const { level } = useAccess()
const viewOnly = computed(() => {
  const area = areaOf(route.path)
  return !!area && level(area) === 1
})

const help = computed(() => (staff.value ? guideOf(guideFor(staff.value.role, off.value), route.path) : undefined))

// Tulisan kecil di layar kasir dibuat lebih besar, termasuk di jendela yang muncul di atas halaman.
useHead({ htmlAttrs: { class: 'pos-big' } })

watch(() => route.path, () => {
  open.value = false
})

// Tamu menekan Panggil: bel berbunyi di semua halaman kasir, lalu diulang tiap 30 detik selama belum ditangani.
let lastRing = 0
let lastCalls = 0
watch(badges, (b) => {
  const n = b?.calls ?? 0
  if (n > lastCalls || (n > 0 && Date.now() - lastRing >= 30000)) {
    lastRing = Date.now()
    ringBell()
  }
  lastCalls = n
})
onMounted(() => {
  window.addEventListener('pointerdown', unlockBell)
  window.addEventListener('keydown', unlockBell)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', unlockBell)
  window.removeEventListener('keydown', unlockBell)
})

async function logout(): Promise<void> {
  await staffLogout()
  await navigateTo('/pos/masuk')
}
</script>

<template>
  <div class="min-h-screen bg-pos lg:flex">
    <aside class="hidden lg:block w-64 shrink-0 bg-festive-side text-tile h-screen sticky top-0 print:hidden border-r-4 border-cinnabar">
      <PosSidebar
        :groups="groups"
        :venue="staffStatus?.venue || venueName"
        :staff="staff"
        @logout="logout"
      />
    </aside>

    <USlideover
      v-model:open="open"
      side="left"
      title="Menu"
      description="Menu kasir"
    >
      <template #content>
        <div class="h-full bg-festive-side text-tile">
          <PosSidebar
            :groups="groups"
            :venue="staffStatus?.venue || venueName"
            :staff="staff"
            @logout="logout"
          />
        </div>
      </template>
    </USlideover>

    <div class="flex-1 min-w-0 flex flex-col">
      <header class="sticky top-0 z-30 bg-pos/95 backdrop-blur border-b border-line print:hidden">
        <div class="flex items-center gap-2 px-4 md:px-6 h-14">
          <UButton
            class="lg:hidden"
            icon="i-lucide-menu"
            color="neutral"
            variant="ghost"
            aria-label="Buka menu"
            @click="open = true"
          />
          <p class="font-display font-extrabold text-lg truncate">
            {{ current?.label ?? 'Kasir' }}
          </p>
          <span class="flex-1" />
          <template v-if="staff && staff.role !== 'floor'">
            <NuxtLink
              v-if="badges?.shift"
              to="/pos/tutup"
              class="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-jade/15 text-jade px-3 py-1 text-xs font-bold"
            >
              <span class="size-2 rounded-full bg-jade" /> Shift sejak {{ jam(badges.shift.opened_at) }}
            </NuxtLink>
            <NuxtLink
              v-else
              to="/pos/tutup"
              class="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-bold"
            >
              Shift belum dibuka
            </NuxtLink>
          </template>
          <NuxtLink
            v-if="badges && badges.calls > 0"
            to="/pos/meja"
            class="inline-flex items-center gap-1.5 rounded-full bg-red-dot text-white px-3 py-1 text-xs font-bold motion-safe:animate-pulse"
          >
            {{ badges.calls }} panggilan
          </NuxtLink>
          <NuxtLink
            v-if="route.path !== '/pos/panduan'"
            :to="{ path: '/pos/panduan', query: help ? { topik: help.id } : {} }"
            class="grid size-10 shrink-0 place-items-center rounded-xl bg-white border border-line"
            aria-label="Panduan halaman ini"
            title="Panduan halaman ini"
          >
            <UIcon
              name="i-lucide-circle-help"
              class="size-5"
            />
          </NuxtLink>
          <button
            type="button"
            class="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm text-ink/70 border border-line md:w-64"
            aria-label="Cari member"
            @click="find = true"
          >
            <UIcon
              name="i-lucide-search"
              class="size-4"
            />
            <span class="hidden md:inline">Cari member</span>
          </button>
        </div>
      </header>
      <!-- Ruang bawah di HP dan tablet supaya tombol terakhir tidak tertutup tab bawah. -->
      <main class="flex-1 min-w-0 p-4 md:p-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6">
        <PosPageStrip
          v-if="current?.pages"
          :item="current"
        />
        <p
          v-if="viewOnly"
          class="mb-4 flex items-center gap-2 rounded-2xl bg-pos px-4 py-3 text-sm font-semibold"
          role="status"
        >
          <UIcon
            name="i-lucide-eye"
            class="size-4 shrink-0"
          />
          Peran Anda hanya bisa melihat halaman ini. Untuk mengubah, minta pemilik.
        </p>
        <slot />
      </main>
    </div>

    <PosTabbar
      v-if="staff"
      :tabs="tabs"
      :all="navPages(groups)"
      @more="open = true"
    />

    <MemberPicker
      v-if="find"
      @close="find = false"
      @pick="(m) => { find = false; navigateTo(`/pos/member/${m.id}`) }"
    />
  </div>
</template>
