<script setup lang="ts">
import { DRAGONS, WINDS, tileLabel, type HandPattern } from '~/utils/mahjong'

defineProps<{ unit: string }>()
const patterns = defineModel<HandPattern[]>({ required: true })
const active = ref<number | null>(null)
const honors = [...WINDS, ...DRAGONS]
function add(honorPair: boolean): void {
  const id = Math.max(999, ...patterns.value.map(p => p.id)) + 1
  patterns.value.push({
    id, honorPair, name: honorPair ? 'Pasangan honor' : '', en: honorPair ? 'Honor Pair' : '',
    v: 1, tiles: honorPair ? [...honors] : [],
  })
  active.value = id
}
function toggle(p: HandPattern, t: string): void {
  if (p.tiles.includes(t)) {
    p.tiles = p.tiles.filter(x => x !== t)
  }
  else {
    p.tiles.push(t)
  }
}
function pick(p: HandPattern, t: string): void {
  if (p.tiles.length < 18 && p.tiles.filter(x => x === t).length < 4) {
    p.tiles.push(t)
  }
}
</script>

<template>
  <div class="space-y-3 border-y border-pos bg-pos/40 p-3">
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="btn btn-main btn-sm"
        :disabled="patterns.length >= 50"
        @click="add(false)"
      >
        + Tambah hand
      </button>
      <button
        type="button"
        class="btn btn-line btn-sm"
        :disabled="patterns.length >= 50"
        @click="add(true)"
      >
        + Pair Honor
      </button>
    </div>
    <section
      v-for="(p, i) in patterns"
      :key="p.id"
      class="space-y-3 rounded-xl border border-pos bg-white p-3"
    >
      <div class="grid gap-3 sm:grid-cols-2">
        <KitField label="Nama Indonesia">
          <input
            v-model.trim="p.name"
            class="field"
            maxlength="60"
            required
          >
        </KitField>
        <KitField label="Nama Inggris (opsional)">
          <input
            v-model.trim="p.en"
            class="field"
            maxlength="60"
          >
        </KitField>
      </div>
      <KitField :label="`Nilai (${unit})`">
        <input
          v-model.number="p.v"
          type="number"
          min="1"
          max="500"
          class="field num"
          required
        >
      </KitField>
      <template v-if="p.honorPair">
        <p class="text-sm">
          Pilih pasangan yang berlaku. Satu pasangan yang cocok sudah cukup. Nilai dihitung sekali per hand.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="t in honors"
            :key="t"
            type="button"
            class="rounded-xl border-2 p-2"
            :class="p.tiles.includes(t) ? 'border-jade bg-jade/10' : 'border-pos opacity-60'"
            :aria-label="`Pasangan ${tileLabel(t)}`"
            :aria-pressed="p.tiles.includes(t)"
            @click="toggle(p, t)"
          >
            <TileRow
              :tiles="[t, t]"
              :size="40"
            />
          </button>
        </div>
      </template>
      <template v-else>
        <p class="text-sm">
          Semua ubin yang dipilih harus ada di tangan. Nilai dihitung sekali. Ketuk ubin terpilih untuk menghapusnya.
        </p>
        <div class="flex flex-wrap gap-2 rounded-xl bg-pos p-3">
          <span
            v-if="!p.tiles.length"
            class="text-sm"
          >Pilih ubin di bawah.</span>
          <MTile
            v-for="(t, j) in p.tiles"
            :key="j"
            :t="t"
            :size="44"
            :label="`Hapus ${tileLabel(t)}`"
            @click="p.tiles.splice(j, 1)"
          />
        </div>
        <button
          type="button"
          class="btn btn-line btn-sm"
          :aria-expanded="active === p.id"
          @click="active = active === p.id ? null : p.id"
        >
          {{ active === p.id ? 'Tutup pilihan' : 'Pilih ubin' }} ({{ p.tiles.length }}/18)
        </button>
        <TilePalette
          v-if="active === p.id"
          @pick="pick(p, $event)"
        />
      </template>
      <button
        type="button"
        class="btn btn-sm btn-line text-red-dot"
        @click="patterns.splice(i, 1)"
      >
        Hapus hand
      </button>
    </section>
  </div>
</template>
