<script setup lang="ts">
import type { Quiz } from '~/data/lessons'

/** Latihan di akhir pelajaran. Jawaban langsung dijelaskan; tidak ada yang disimpan. */
const props = defineProps<{ items: Quiz[] }>()
const picked = ref<Record<number, number>>({})
const answered = computed(() => Object.keys(picked.value).length)
const right = computed(() => props.items.filter((q, i) => picked.value[i] === q.answer).length)

function look(i: number, j: number): string {
  const p = picked.value[i]
  if (p === undefined) {
    return 'border-[var(--tema-line)] bg-white hover:bg-[var(--tema-bg)]'
  }
  if (j === props.items[i]?.answer) {
    return 'border-[#1b7f3b] bg-[#e6f4ea] font-bold text-[#14532d]'
  }
  return j === p ? 'border-[#c62828] bg-[#fdecea] text-[#8e1b1b]' : 'border-[var(--tema-line)] bg-white text-tile/60'
}
</script>

<template>
  <section aria-label="Latihan">
    <h2 class="font-display text-2xl font-extrabold">
      Latihan
    </h2>
    <ol class="mt-3 space-y-4">
      <li
        v-for="(q, i) in items"
        :key="i"
        class="panel p-4"
      >
        <p class="font-bold">
          {{ i + 1 }}. {{ q.q }}
        </p>
        <TileRow
          v-if="q.tiles"
          class="mt-3"
          :groups="q.tiles"
          :size="46"
        />
        <div class="mt-3 grid gap-2">
          <button
            v-for="(o, j) in q.options"
            :key="j"
            type="button"
            class="flex min-h-12 items-center justify-between gap-3 rounded-xl border-2 px-4 py-2 text-left"
            :class="look(i, j)"
            :disabled="picked[i] !== undefined"
            @click="picked[i] = j"
          >
            {{ o }}
            <UIcon
              v-if="picked[i] !== undefined && (j === q.answer || j === picked[i])"
              :name="j === q.answer ? 'i-lucide-check' : 'i-lucide-x'"
              class="size-5 shrink-0"
            />
          </button>
        </div>
        <p
          v-if="picked[i] !== undefined"
          class="mt-3 text-sm"
          role="status"
        >
          <b>{{ picked[i] === q.answer ? 'Benar.' : 'Belum tepat.' }}</b> {{ q.why }}
        </p>
      </li>
    </ol>
    <div
      v-if="answered === items.length"
      class="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--tema-soft)] p-4"
    >
      <b>{{ right }} dari {{ items.length }} benar</b>
      <button
        type="button"
        class="btn btn-line min-h-11"
        @click="picked = {}"
      >
        Ulangi
      </button>
    </div>
  </section>
</template>
