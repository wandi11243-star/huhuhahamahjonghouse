<script setup lang="ts">
import { fmtPoin, rupiah } from '~/utils/format'

/** Satu baris member: avatar ubin, panggilan, tingkat, kode, saldo, poin. Sama dengan MemberLine versi lama. */
defineProps<{ m: { nickname: string, avatar?: string | null, member_code: string, balance: number, points: number, tier?: { key: string, name: string } | null } }>()
</script>

<template>
  <div class="flex items-center gap-3">
    <TileAvatar
      :id="m.avatar ?? undefined"
      :size="32"
    />
    <div class="flex-1 min-w-0">
      <p class="font-bold truncate">
        {{ m.nickname }}
        <KitTierChip :tier="m.tier" />
      </p>
      <p class="text-xs text-ink/75 num">
        {{ m.member_code }}, saldo {{ rupiah(m.balance) }}, {{ fmtPoin(m.points) }} poin
      </p>
    </div>
    <slot name="right" />
  </div>
</template>
