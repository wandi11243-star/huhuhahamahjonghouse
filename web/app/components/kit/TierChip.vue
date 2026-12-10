<script setup lang="ts">
/** Label tingkat member (Gold, Silver, Member), sama dengan TierChip versi lama. */
defineProps<{ tier?: { key: string, name: string } | null }>()
const TIER: Record<string, string> = { gold: 'bg-gold text-ink', silver: 'bg-[#D7DEE3] text-ink', member: 'bg-tile-dim text-ink' }
</script>

<template>
  <span
    v-if="tier"
    class="inline-block rounded-full px-2 py-0.5 text-xs font-bold"
    :class="TIER[tier.key] ?? TIER.member"
  >{{ tier.name }}</span>
</template>
