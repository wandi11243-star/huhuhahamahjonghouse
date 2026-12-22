<script setup lang="ts">
import { isPhoto, photoUrl } from '~/utils/photo'

const props = withDefaults(defineProps<{ id?: string, size?: number }>(), { id: 'chun', size: 36 })

// Avatar pemain: ubin mahjong, atau foto profil bila member mengunggahnya. Foto yang gagal dimuat kembali jadi ubin.
const broken = ref('')
const photo = computed(() => (isPhoto(props.id) && broken.value !== props.id ? photoUrl(props.id) : ''))
const TILES: Record<string, [string, string]> = {
  chun: ['中', 'text-red-dot'], hatsu: ['發', 'text-jade'], haku: ['', ''],
  east: ['東', 'text-ink'], south: ['南', 'text-ink'], west: ['西', 'text-ink'], north: ['北', 'text-ink'],
}
const glyph = computed(() => (TILES[props.id] ?? TILES.chun)![0])
const color = computed(() => (TILES[props.id] ?? TILES.chun)![1])
const style = computed(() => ({
  width: `${props.size * 0.78}px`,
  height: `${props.size}px`,
  borderRadius: `${props.size * 0.16}px`,
  fontSize: `${props.size * 0.52}px`,
  boxShadow: `0 ${Math.max(2, props.size * 0.08)}px 0 #138A3F`,
  lineHeight: 1,
}))
</script>

<template>
  <img
    v-if="photo"
    :src="photo"
    alt=""
    class="shrink-0 bg-tile object-cover"
    :width="size"
    :height="size"
    :style="{ width: `${size}px`, height: `${size}px`, borderRadius: `${size * 0.24}px`, boxShadow: `0 0 0 ${Math.max(1.5, size * 0.03)}px #138A3F` }"
    @error="broken = id"
  >
  <span
    v-else
    aria-hidden="true"
    class="inline-flex shrink-0 items-center justify-center bg-tile font-serif font-bold"
    :class="color"
    :style="style"
  >
    <span
      v-if="id === 'haku'"
      :style="{ width: '56%', height: '66%', border: `${Math.max(1.5, size * 0.05)}px solid #1F4FA3`, borderRadius: `${size * 0.05}px` }"
    />
    <template v-else>{{ glyph }}</template>
  </span>
</template>
