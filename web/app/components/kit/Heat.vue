<script setup lang="ts">
/** Peta jam ramai: persen meja terpakai per jam per hari usaha, sama dengan Heat versi lama. */
const props = withDefaults(defineProps<{ heat: { day: string, hours: number[] }[], cutoff?: number }>(), { cutoff: 4 })
const rows = computed(() => props.heat.slice(-14))
const cols = computed(() => Array.from({ length: 24 }, (_, i) => (i + props.cutoff) % 24))
const tone = (v: number): string => v >= 80 ? 'bg-jade-deep' : v >= 50 ? 'bg-jade' : v >= 25 ? 'bg-jade/55' : v > 0 ? 'bg-jade/20' : 'bg-pos'
</script>

<template>
  <div class="overflow-x-auto">
    <table
      class="text-[10px] border-separate border-spacing-[2px]"
      aria-label="Persen meja terpakai per jam"
    >
      <thead>
        <tr>
          <th />
          <th
            v-for="(h, i) in cols"
            :key="i"
            class="font-normal text-ink/60 w-5"
          >
            {{ i % 3 === 0 ? h : '' }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in rows"
          :key="r.day"
        >
          <th class="font-normal text-ink/60 pr-1 text-right whitespace-nowrap">
            {{ r.day.slice(5) }}
          </th>
          <td
            v-for="(v, i) in r.hours"
            :key="i"
            :title="`${r.day} jam ${cols[i]}: ${v}%`"
            class="size-5 rounded"
            :class="tone(v)"
          />
        </tr>
      </tbody>
    </table>
    <p class="flex items-center gap-2 text-xs text-ink/60 mt-1">
      Sepi <span class="size-3 rounded bg-pos" /><span class="size-3 rounded bg-jade/20" /><span class="size-3 rounded bg-jade/55" /><span class="size-3 rounded bg-jade" /><span class="size-3 rounded bg-jade-deep" /> Penuh
    </p>
  </div>
</template>
