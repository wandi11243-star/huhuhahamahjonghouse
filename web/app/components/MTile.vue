<script setup lang="ts">
import { tileFace, tileLabel } from '~/utils/mahjong'

const props = withDefaults(defineProps<{ t: string, size?: number, dim?: boolean, badge?: number | string, label?: string }>(), { size: 44, dim: false, badge: undefined, label: undefined })
// "click" sengaja tidak dideklarasikan: listener dari luar masuk ke $attrs, dan ubin yang bisa diklik dirender sebagai tombol.

// Ubin mahjong digambar dengan SVG: karakter, bulat, bambu, angin, naga, bunga, joker.
const DOTS: Record<number, number[][]> = {
  1: [[50, 50]], 2: [[50, 28], [50, 72]], 3: [[26, 24], [50, 50], [74, 76]], 4: [[30, 28], [70, 28], [30, 72], [70, 72]],
  5: [[30, 26], [70, 26], [50, 50], [30, 74], [70, 74]], 6: [[32, 22], [68, 22], [32, 50], [68, 50], [32, 78], [68, 78]],
  7: [[24, 18], [50, 26], [76, 34], [32, 60], [68, 60], [32, 84], [68, 84]], 8: [[32, 16], [68, 16], [32, 39], [68, 39], [32, 62], [68, 62], [32, 85], [68, 85]],
  9: [[22, 20], [50, 20], [78, 20], [22, 50], [50, 50], [78, 50], [22, 80], [50, 80], [78, 80]],
}
const STICKS: Record<number, number[][]> = {
  2: [[50, 28], [50, 72]], 3: [[50, 26], [30, 72], [70, 72]], 4: [[32, 28], [68, 28], [32, 72], [68, 72]],
  5: [[26, 28], [74, 28], [50, 50], [26, 72], [74, 72]], 6: [[24, 28], [50, 28], [76, 28], [24, 72], [50, 72], [76, 72]],
  7: [[50, 18], [24, 50], [50, 50], [76, 50], [24, 82], [50, 82], [76, 82]], 8: [[20, 28], [40, 28], [60, 28], [80, 28], [20, 72], [40, 72], [60, 72], [80, 72]],
  9: [[22, 18], [50, 18], [78, 18], [22, 50], [50, 50], [78, 50], [22, 82], [50, 82], [78, 82]],
}
const COLORS = { red: '#C62828', green: '#1B7F3B', blue: '#1F3F8F', ink: '#1A1A1A' }
type Tone = keyof typeof COLORS
// Warna tiap bulatan, mengikuti susunan ubin bulat yang umum (hijau, merah, biru tua).
const DOT_TONES: Record<number, Tone[]> = {
  1: ['green'], 2: ['green', 'blue'], 3: ['blue', 'red', 'green'], 4: ['blue', 'green', 'green', 'blue'],
  5: ['blue', 'green', 'red', 'green', 'blue'], 6: ['green', 'green', 'red', 'red', 'red', 'red'],
  7: ['green', 'green', 'green', 'red', 'red', 'red', 'red'], 8: Array<Tone>(8).fill('blue'),
  9: ['blue', 'blue', 'blue', 'red', 'red', 'red', 'green', 'green', 'green'],
}
// Batang bambu yang merah: tengah ubin 5, atas ubin 7, kolom tengah ubin 9.
const RED_STICK: Record<number, number[]> = { 5: [2], 7: [0], 9: [1, 4, 7] }

const face = computed(() => tileFace(props.t))
const n = computed(() => Number(face.value.top))
const dotR = computed(() => (n.value === 1 ? 26 : n.value <= 4 ? 15 : n.value <= 6 ? 12 : 10))
const stickH = computed(() => (n.value >= 7 ? 26 : 34))
const dots = computed(() => DOTS[n.value] ?? [])
const sticks = computed(() => STICKS[n.value] ?? [])
const bodyStyle = computed(() => ({
  width: `${props.size * 0.74}px`,
  height: `${props.size}px`,
  fontSize: `${props.size * 0.42}px`,
  borderRadius: `${props.size * 0.12}px`,
  boxShadow: `0 ${Math.max(1, props.size * 0.04)}px 0 #c9c9c9`,
}))
const dotTone = (i: number): string => COLORS[DOT_TONES[n.value]?.[i] ?? 'blue']
const stickTone = (i: number): string => (RED_STICK[n.value]?.includes(i) ? COLORS.red : COLORS.green)
const aria = computed(() => props.label ?? tileLabel(props.t))
</script>

<template>
  <component
    :is="$attrs.onClick ? 'button' : 'span'"
    :type="$attrs.onClick ? 'button' : undefined"
    :role="$attrs.onClick ? undefined : 'img'"
    :aria-label="aria"
    class="inline-flex"
    :class="$attrs.onClick ? 'transition-transform active:translate-y-0.5' : ''"
  >
    <span
      class="relative inline-flex shrink-0 items-center justify-center border border-[#9a9a9a] bg-white"
      :class="dim ? 'opacity-40' : ''"
      :style="bodyStyle"
    >
      <span class="h-[86%] w-[86%]">
        <svg
          v-if="face.suit === 'p'"
          viewBox="0 0 100 100"
          class="h-full w-full"
          aria-hidden="true"
        >
          <g
            v-for="(d, i) in dots"
            :key="i"
          >
            <circle
              :cx="d[0]"
              :cy="d[1]"
              :r="dotR"
              fill="none"
              :stroke="dotTone(i)"
              :stroke-width="n === 1 ? 4 : 3"
            />
            <circle
              :cx="d[0]"
              :cy="d[1]"
              :r="dotR * 0.66"
              fill="none"
              :stroke="n === 1 ? COLORS.red : dotTone(i)"
              :stroke-width="n === 1 ? 3 : 1.6"
              :stroke-dasharray="n === 1 ? '4 3' : undefined"
            />
            <circle
              :cx="d[0]"
              :cy="d[1]"
              :r="dotR * 0.3"
              :fill="n === 1 ? COLORS.red : dotTone(i)"
            />
          </g>
        </svg>
        <svg
          v-else-if="face.suit === 's' && n === 1"
          viewBox="0 0 100 100"
          class="h-full w-full"
          aria-hidden="true"
        >
          <!-- Burung di atas bambu: badan hijau, jambul, sayap, dan ekor merah. -->
          <path
            d="M36 74 C30 84 24 90 16 94 M40 76 C38 86 34 92 28 96 M44 76 C46 86 44 92 40 97"
            fill="none"
            :stroke="COLORS.green"
            stroke-width="4"
            stroke-linecap="round"
          />
          <path
            d="M38 74 C34 82 30 88 22 92"
            fill="none"
            :stroke="COLORS.red"
            stroke-width="2"
            stroke-linecap="round"
          />
          <path
            d="M58 28 C70 26 76 36 72 46 C70 54 66 60 60 66 C54 74 44 80 36 76 C30 72 32 62 38 56 C44 50 48 44 50 36 C52 30 54 29 58 28Z"
            :fill="COLORS.green"
          />
          <path
            d="M44 58 C50 52 58 50 62 54 C58 62 50 70 40 72 C40 66 41 62 44 58Z"
            :fill="COLORS.red"
          />
          <path
            d="M46 62 C51 60 55 60 58 58 M44 67 C49 66 52 64 55 62"
            fill="none"
            stroke="#fff"
            stroke-width="1.6"
            stroke-linecap="round"
          />
          <path
            d="M58 28 C56 20 60 14 66 12 C64 18 66 22 70 24 C66 24 62 26 58 28Z"
            :fill="COLORS.red"
          />
          <path
            d="M72 36 L84 34 L73 42Z"
            :fill="COLORS.red"
          />
          <circle
            cx="65"
            cy="35"
            r="3.4"
            fill="#fff"
          />
          <circle
            cx="65.6"
            cy="35"
            r="1.8"
            :fill="COLORS.ink"
          />
          <path
            d="M52 74 L50 84 M60 70 L60 84"
            :stroke="COLORS.red"
            stroke-width="2.4"
            stroke-linecap="round"
          />
          <rect
            x="38"
            y="83"
            width="38"
            height="6"
            rx="3"
            :fill="COLORS.green"
          />
          <rect
            x="56"
            y="82"
            width="3"
            height="8"
            fill="#fff"
            opacity="0.7"
          />
        </svg>
        <svg
          v-else-if="face.suit === 's'"
          viewBox="0 0 100 100"
          class="h-full w-full"
          aria-hidden="true"
        >
          <g
            v-for="(d, i) in sticks"
            :key="i"
          >
            <rect
              :x="(d[0] ?? 0) - 4"
              :y="(d[1] ?? 0) - stickH / 2"
              width="8"
              :height="stickH"
              rx="3"
              :fill="stickTone(i)"
            />
            <rect
              v-for="y in [-stickH / 2, -1.5, stickH / 2 - 3]"
              :key="y"
              :x="(d[0] ?? 0) - 6"
              :y="(d[1] ?? 0) + y"
              width="12"
              height="3"
              rx="1.5"
              :fill="stickTone(i)"
            />
            <rect
              :x="(d[0] ?? 0) - 1"
              :y="(d[1] ?? 0) - stickH / 2 + 4"
              width="2"
              :height="stickH - 8"
              fill="#fff"
              opacity=".45"
            />
          </g>
        </svg>
        <svg
          v-else-if="face.frame"
          viewBox="0 0 100 100"
          class="h-full w-full"
          aria-hidden="true"
        >
          <rect
            x="22"
            y="16"
            width="56"
            height="68"
            rx="6"
            fill="none"
            :stroke="COLORS.blue"
            stroke-width="6"
          />
          <rect
            x="32"
            y="27"
            width="36"
            height="46"
            rx="3"
            fill="none"
            :stroke="COLORS.blue"
            stroke-width="2.5"
          />
        </svg>
        <span
          v-else
          class="flex h-full flex-col items-center justify-center leading-none"
          :style="{ color: COLORS[face.tone] }"
          aria-hidden="true"
        >
          <span
            class="font-serif font-bold"
            :style="{ fontSize: face.bottom ? '1.05em' : '1.5em', color: t.charAt(0) === 'm' ? COLORS.ink : undefined }"
          >{{ face.top }}</span>
          <span
            v-if="face.bottom"
            class="font-serif font-bold"
            :class="face.bottom.length > 2 ? 'mt-[.12em] text-[.38em] tracking-tight' : 'mt-[.05em] text-[.95em]'"
            :style="{ color: t.charAt(0) === 'm' || t === 'jk' ? COLORS.red : undefined }"
          >{{ face.bottom }}</span>
        </span>
      </span>
      <span
        v-if="badge"
        class="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[11px] font-bold text-tile"
      >{{ badge }}</span>
    </span>
  </component>
</template>
