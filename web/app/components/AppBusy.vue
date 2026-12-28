<!--
  Layar "sedang bekerja": ikon, garis bergeser, dan satu baris keterangan di atas halaman yang diburamkan.
  Muncul saat pindah halaman, saat data pertama layar dimuat, dan saat menyimpan.
  Menunggu 300 ms dulu supaya kerja yang cepat tidak berkedip.
-->
<script setup lang="ts">
import { busy } from '~/utils/busy'

const { isLoading: changingPage } = useLoadingIndicator()
const route = useRoute()
const { logo } = useVenue()
watch(() => route.fullPath, () => {
  busy.openedAt = Date.now()
}, { immediate: true })

const text = computed(() => {
  if (busy.writes) return busy.label || 'Memproses…'
  if (changingPage.value) return 'Membuka halaman…'
  if (busy.reads) return 'Memuat data…'
  return ''
})
// Papan TV berjalan sendiri tanpa orang di depannya; tidak perlu ditutup layar muat.
const shown = computed(() => Boolean(text.value) && route.path !== '/tv')

const visible = ref(false)
let wait: ReturnType<typeof setTimeout> | undefined
watch(shown, (on) => {
  clearTimeout(wait)
  if (!on) {
    visible.value = false
    return
  }
  wait = setTimeout(() => {
    visible.value = true
  }, 300)
})
onBeforeUnmount(() => clearTimeout(wait))
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0"
    >
      <div
        v-if="visible && shown"
        role="status"
        aria-live="polite"
        class="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-3.5 bg-pos/40 backdrop-blur-sm print:hidden"
      >
        <img
          :src="logo"
          alt=""
          width="96"
          height="96"
          class="size-24 object-contain drop-shadow-md"
        >
        <div
          class="busy-bar"
          aria-hidden="true"
        />
        <p class="max-w-xs px-4 text-center text-sm font-semibold text-ink/80">
          {{ text }}
        </p>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.busy-bar {
  position: relative;
  width: 64px;
  height: 3px;
  overflow: hidden;
  border-radius: 9999px;
  background-color: rgb(0 0 0 / 0.12);
}
.busy-bar::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: -50%;
  width: 50%;
  border-radius: 9999px;
  background-color: var(--color-felt);
  animation: busy-slide 1.2s ease-in-out infinite;
}
@keyframes busy-slide {
  0% { left: -50%; }
  100% { left: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .busy-bar::after {
    animation: none;
    left: 25%;
  }
}
</style>
