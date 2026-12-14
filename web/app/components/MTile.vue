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
const COLORS = { red: '#C9281F', green: '#1E7A4F', blue: '#1F4FA3', ink: '#2A1512' }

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
  borderRadius: `${props.size * 0.14}px`,
  boxShadow: `0 ${Math.max(2, props.size * 0.07)}px 0 #138A3F`,
}))
const redDot = (i: number): boolean => i % 3 === 0 && n.value > 2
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
      class="relative inline-flex shrink-0 items-center justify-center border border-[#EBDCC4] bg-tile"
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
              :stroke="redDot(i) ? COLORS.red : COLORS.blue"
              :stroke-width="n === 1 ? 6 : 4"
            />
            <circle
              :cx="d[0]"
              :cy="d[1]"
              :r="dotR * 0.38"
              :fill="redDot(i) ? COLORS.red : COLORS.green"
            />
          </g>
        </svg>
        <svg
          v-else-if="face.suit === 's' && n === 1"
          viewBox="0 0 100 100"
          class="h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M50 18 C30 30 28 60 50 84 C72 60 70 30 50 18Z"
            :fill="COLORS.green"
          />
          <circle
            cx="50"
            cy="40"
            r="8"
            :fill="COLORS.red"
          />
          <path
            d="M50 84 V94"
            :stroke="COLORS.green"
            stroke-width="5"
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
              :x="(d[0] ?? 0) - 5"
              :y="(d[1] ?? 0) - stickH / 2"
              width="10"
              :height="stickH"
              rx="5"
              :fill="i === 0 && (n === 5 || n === 7 || n === 9) ? COLORS.red : COLORS.green"
            />
            <rect
              :x="(d[0] ?? 0) - 6"
              :y="(d[1] ?? 0) - 2"
              width="12"
              height="4"
              rx="2"
              fill="#FFFDF2"
              opacity=".55"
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
            :style="{ fontSize: face.bottom ? '1.05em' : '1.5em' }"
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
