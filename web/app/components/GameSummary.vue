<script setup lang="ts">
import type { Seat } from '~/types/game'

// Hasil game di meja: urutan skor, juara, dan poin pemain sendiri. Muncul tiap 8 hand dan saat game selesai.
const props = defineProps<{ seats: Seat[], hands: number, ended: boolean, canEnd: boolean }>()
const emit = defineEmits<{ next: [], end: [], close: [] }>()

const fmt = (n: number): string => (n || 0).toLocaleString('id-ID')
const ranked = computed(() => {
  const list = props.seats.filter(s => !s.empty).sort((a, b) => b.total - a.total)
  return list.map(s => ({ ...s, rank: list.findIndex(x => x.total === s.total) + 1 }))
})
const me = computed(() => ranked.value.find(s => s.you))
const champs = computed(() => ranked.value.filter(s => s.rank === 1))
</script>

<template>
  <AppSheet
    :title="ended ? 'Game selesai' : `Hasil ${hands} hand`"
    :sub="ended ? `${hands} hand dimainkan` : 'Lanjut main lagi, atau selesaikan game sekarang.'"
    @close="ended ? emit('close') : emit('next')"
  >
    <div class="rounded-3xl bg-felt p-4 text-center text-tile">
      <UIcon
        name="i-lucide-trophy"
        class="size-10 text-gold"
      />
      <p class="text-sm opacity-80">
        {{ champs.length > 1 ? 'Juara bersama' : 'Juara' }}
      </p>
      <p class="font-display text-2xl font-extrabold leading-tight">
        {{ champs.map(s => s.name).join(' & ') || '-' }}
      </p>
      <p class="num text-lg font-bold">
        {{ fmt(champs[0]?.total ?? 0) }} poin
      </p>
    </div>

    <p
      v-if="me"
      class="mt-3 rounded-2xl bg-gold/20 p-3 text-center"
    >
      <span class="block text-sm">Poin kamu</span>
      <b class="num font-display text-3xl">{{ fmt(me.total) }}</b>
      <span class="block text-sm font-semibold">Peringkat {{ me.rank }} dari {{ ranked.length }}</span>
    </p>

    <ol class="mt-3 divide-y divide-pos">
      <li
        v-for="s in ranked"
        :key="s.seat"
        class="flex items-center gap-3 py-2.5"
        :class="s.you ? 'font-bold' : ''"
      >
        <span
          class="grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold"
          :class="s.rank === 1 ? 'bg-gold text-ink' : 'bg-pos'"
        >{{ s.rank }}</span>
        <span class="flex-1 truncate">{{ s.name }}<template v-if="s.you"> (kamu)</template></span>
        <b class="num">{{ fmt(s.total) }}</b>
      </li>
    </ol>

    <template #footer>
      <div
        v-if="!ended"
        class="grid grid-cols-2 gap-2"
      >
        <UButton
          block
          size="lg"
          icon="i-lucide-play"
          @click="emit('next')"
        >
          Lanjut main
        </UButton>
        <UButton
          v-if="canEnd"
          block
          size="lg"
          color="neutral"
          variant="soft"
          icon="i-lucide-flag"
          @click="emit('end')"
        >
          Selesai
        </UButton>
      </div>
      <UButton
        v-else
        block
        size="lg"
        @click="emit('close')"
      >
        Tutup
      </UButton>
    </template>
  </AppSheet>
</template>
