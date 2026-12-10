<script setup lang="ts">
import type { StaffMe } from '~/types/api'
import type { NavGroup } from '~/utils/nav'

defineProps<{ groups: NavGroup[], venue: string, day: string, staff: StaffMe | null }>()
defineEmits<{ logout: [] }>()
const route = useRoute()
const { logo } = useVenue()

function active(to: string, exact?: boolean): boolean {
  return exact ? route.path === to : route.path.startsWith(to)
}
</script>

<template>
  <div class="flex flex-col h-full">
    <NuxtLink
      to="/pos"
      class="flex items-center gap-3 px-5 pt-5 pb-4"
    >
      <img
        :src="logo"
        alt=""
        class="h-14 w-auto shrink-0 drop-shadow-[0_3px_6px_rgba(0,0,0,.35)]"
      >
      <span class="min-w-0">
        <span class="block font-display font-extrabold text-base leading-tight">{{ venue }}</span>
        <span class="block text-xs text-tile/75 mt-0.5 num">Hari usaha {{ day }}</span>
      </span>
    </NuxtLink>

    <nav
      class="scroll-ghost flex-1 overflow-y-auto px-3 pb-3 space-y-5"
      aria-label="Menu kasir"
    >
      <div
        v-for="g in groups"
        :key="g.title"
      >
        <p class="px-3 mb-1 text-xs font-semibold text-tile/55">
          {{ g.title }}
        </p>
        <ul class="space-y-0.5">
          <li
            v-for="i in g.items"
            :key="i.to"
          >
            <NuxtLink
              :to="i.to"
              class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold"
              :class="active(i.to, i.exact) ? 'bg-tile text-ink shadow-[0_3px_0_var(--color-cinnabar)]' : 'text-tile/90 hover:bg-white/10'"
            >
              <UIcon
                :name="i.icon"
                class="size-[18px]"
              />
              <span class="truncate">{{ i.label }}</span>
              <span
                v-if="i.badge"
                class="ml-auto min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold grid place-items-center num"
                :class="i.tone === 'gold' ? 'bg-gold text-ink' : 'bg-red-dot text-white'"
              >{{ i.badge }}</span>
            </NuxtLink>
          </li>
        </ul>
      </div>
      <div>
        <p class="px-3 mb-1 text-xs font-semibold text-tile/55">
          Layar
        </p>
        <a
          href="/tv"
          target="_blank"
          rel="noreferrer"
          class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-tile/85 hover:bg-white/10"
        ><UIcon
          name="i-lucide-tv"
          class="size-[18px]"
        /> Papan TV</a>
        <NuxtLink
          to="/pos/pesanan?layar=semua"
          class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-tile/85 hover:bg-white/10"
        >
          <UIcon
            name="i-lucide-chef-hat"
            class="size-[18px]"
          /> Layar dapur
        </NuxtLink>
      </div>
    </nav>

    <div
      v-if="staff"
      class="p-4 border-t border-tile/10 flex items-center gap-3"
    >
      <span class="size-9 rounded-full bg-felt-light grid place-items-center font-bold">{{ staff.name.slice(0, 1) }}</span>
      <span class="flex-1 min-w-0 text-sm">
        <b class="block truncate">{{ staff.name }}</b>
        <span class="text-tile/70 text-xs">{{ ROLE_LABEL[staff.role] }}{{ staff.supervisor && staff.role !== 'owner' ? ', supervisor' : '' }}</span>
      </span>
      <UButton
        icon="i-lucide-log-out"
        color="neutral"
        variant="ghost"
        class="text-tile"
        aria-label="Keluar"
        @click="$emit('logout')"
      />
    </div>
  </div>
</template>
