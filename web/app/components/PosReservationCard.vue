<script setup lang="ts">
import { jam, rupiah } from '~/utils/format'
import type { Reservation } from '~/types/reservation'

/** Satu reservasi dengan tombol tindakannya. Dipakai di daftar dan di rincian kalender. */
defineProps<{ r: Reservation, money: boolean, remind: string }>()
defineEmits<{ dp: [mode: 'bayar' | 'akhir'], edit: [], status: [status: string], arrive: [] }>()

const STATUS: Record<string, [string, 'gold' | 'green' | 'soft' | 'red']> = {
  aktif: ['Menunggu', 'gold'],
  datang: ['Sudah datang', 'green'],
  batal: ['Batal', 'soft'],
  tidak_datang: ['Tidak datang', 'red'],
}
const DP: Record<string, string> = { dibayar: 'DP dibayar', dipakai: 'DP terpakai', hangus: 'DP hangus', dikembalikan: 'DP dikembalikan' }
</script>

<template>
  <div
    class="rounded-2xl p-3 flex flex-wrap items-center gap-3"
    :class="r.status === 'batal' ? 'opacity-55' : ''"
  >
    <div class="font-display text-2xl font-extrabold num w-20">
      {{ jam(r.start_at) }}
    </div>
    <div class="flex-1 min-w-48">
      <p class="font-bold">
        {{ r.name }}{{ r.nickname ? ` (${r.nickname})` : '' }}, {{ r.pax }} orang
      </p>
      <p class="text-sm text-ink/70">
        {{ r.table_name || 'Meja belum ditentukan' }}, {{ Math.round(r.duration_min / 6) / 10 }} jam{{ r.note ? `. ${r.note}` : '' }}
      </p>
      <div class="flex gap-1.5 mt-1">
        <KitPill :tone="STATUS[r.status]?.[1] ?? 'soft'">
          {{ STATUS[r.status]?.[0] ?? r.status }}
        </KitPill>
        <KitPill
          v-if="r.dp_status !== 'tidak'"
          :tone="r.dp_status === 'dibayar' ? 'felt' : 'soft'"
        >
          {{ DP[r.dp_status] }} {{ rupiah(r.dp_amount) }}
        </KitPill>
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      <a
        v-if="r.phone"
        class="btn btn-soft py-1.5"
        target="_blank"
        rel="noreferrer"
        :href="remind"
      >
        <UIcon
          name="i-lucide-message-circle"
          class="size-4"
        /> WA
      </a>
      <button
        v-if="money && r.status === 'aktif' && r.dp_status === 'tidak'"
        type="button"
        class="btn btn-soft py-1.5"
        @click="$emit('dp', 'bayar')"
      >
        <UIcon
          name="i-lucide-wallet"
          class="size-4"
        /> Catat DP
      </button>
      <button
        v-if="money && r.dp_status === 'dibayar'"
        type="button"
        class="btn btn-soft py-1.5"
        @click="$emit('dp', 'akhir')"
      >
        Urus DP
      </button>
      <template v-if="r.status === 'aktif'">
        <button
          type="button"
          class="btn btn-main py-1.5"
          @click="$emit('arrive')"
        >
          Tamu datang
        </button>
        <button
          type="button"
          class="btn btn-soft py-1.5"
          @click="$emit('edit')"
        >
          Ubah
        </button>
        <button
          type="button"
          class="btn btn-soft py-1.5"
          @click="$emit('status', 'tidak_datang')"
        >
          Tidak datang
        </button>
        <button
          type="button"
          class="btn btn-soft py-1.5"
          @click="$emit('status', 'batal')"
        >
          Batal
        </button>
      </template>
      <button
        v-if="r.status === 'batal' || r.status === 'tidak_datang'"
        type="button"
        class="btn btn-soft py-1.5"
        @click="$emit('status', 'aktif')"
      >
        Aktifkan lagi
      </button>
    </div>
  </div>
</template>
