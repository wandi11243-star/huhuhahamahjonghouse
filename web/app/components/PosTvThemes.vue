<script setup lang="ts">
/** Pilih tema papan TV. Kuncinya sama dengan SettingsService::TV_THEMES. TV ikut berganti sendiri dalam sekitar 10 detik. */
const props = defineProps<{ s: Record<string, unknown> | null }>()
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()

const THEMES = [
  { key: 'klasik', name: 'Klasik', note: 'Papan putih dengan juara di kiri.' },
  { key: 'panggung', name: 'Panggung Juara', note: 'Podium 1-2-3 dengan foto pemain dan maskot.' },
  { key: 'neon', name: 'Malam Neon', note: 'Gelap menyala, batang mengikuti skor.' },
] as const
/** Podium di gambar kecil: x, tinggi, warna, ukuran wajah. */
const PODIUM = [[36, 20, '#dfe4ea', 8], [58, 30, '#ffd65a', 10], [80, 14, '#dd9b62', 8]] as const

const err = ref('')
const busy = ref(false)
const rotate = computed(() => Number(props.s?.tv_rotate ?? 0) === 1)
const current = computed(() => (rotate.value ? '' : String(props.s?.tv_theme ?? 'klasik')))

async function save(body: Record<string, string | number>): Promise<void> {
  err.value = ''
  busy.value = true
  try {
    await post('/pos/settings', body)
    emit('saved')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <KitPanel
    title="Tema papan TV"
    icon="i-lucide-palette"
    tone="red"
  >
    <KitErr :msg="err" />
    <div
      class="grid gap-3 sm:grid-cols-3"
      role="group"
      aria-label="Tema papan TV"
    >
      <button
        v-for="t in THEMES"
        :key="t.key"
        type="button"
        class="flex flex-col items-stretch rounded-2xl border-2 bg-white p-3 text-left"
        :class="current === t.key ? 'border-jade ring-2 ring-jade/30' : 'border-line'"
        :aria-pressed="current === t.key"
        :disabled="busy"
        @click="save({ tv_theme: t.key, tv_rotate: 0 })"
      >
        <svg
          viewBox="0 0 160 90"
          class="w-full rounded-lg"
          aria-hidden="true"
        >
          <g v-if="t.key === 'klasik'">
            <path
              d="M0 0h160v90H0z"
              fill="#0f6b35"
            />
            <path
              d="M10 16h48v8H10zM16 54h13v16H16z"
              fill="#fffcf3"
            />
            <path
              d="M70 14h80v62H70z"
              fill="#fff"
            />
            <path
              v-for="i in 5"
              :key="i"
              :d="`M76 ${8 + i * 11}h68v7H76z`"
              :fill="i === 1 ? '#ffe09a' : '#f3ebe0'"
            />
          </g>
          <g v-else-if="t.key === 'panggung'">
            <path
              d="M0 0h160v90H0z"
              fill="#a81c20"
            />
            <image
              href="/maskot.svg"
              x="4"
              y="50"
              width="28"
              height="32"
            />
            <g
              v-for="[x, h, c, r] in PODIUM"
              :key="x"
            >
              <path
                :d="`M${x} ${82 - h}h20v${h}h-20z`"
                :fill="c"
              />
              <circle
                :cx="x + 10"
                :cy="80 - h - r"
                :r="r"
                fill="#fffcf3"
              />
            </g>
            <path
              d="M108 16h44v66h-44z"
              fill="#fff"
            />
          </g>
          <g v-else>
            <path
              d="M0 0h160v90H0z"
              fill="#07091a"
            />
            <path
              d="M10 10h60v8H10z"
              fill="#4df3ff"
            />
            <g
              v-for="i in 4"
              :key="i"
              :fill="i === 1 ? '#ff5fc4' : '#4df3ff'"
            >
              <path
                :d="`M10 ${12 + i * 14}h140v10H10z`"
                opacity=".18"
              />
              <path
                :d="`M10 ${12 + i * 14}h${150 - i * 28}v10H10z`"
                opacity=".5"
              />
            </g>
          </g>
        </svg>
        <span class="mt-2 flex items-center justify-between gap-2 font-bold">{{ t.name }}
          <UIcon
            v-if="current === t.key"
            name="i-lucide-circle-check"
            class="size-5 text-jade"
          />
        </span>
        <span class="block text-sm text-ink/70">{{ t.note }}</span>
      </button>
    </div>
    <div class="mt-4 flex items-center justify-between gap-3 rounded-xl bg-pos p-3">
      <span>
        <b class="block">Ganti otomatis tiap hari</b>
        <span class="text-sm text-ink/70">Ketiga tema bergilir, berganti saat hari usaha berganti.</span>
      </span>
      <KitSwitch
        :on="rotate"
        label="Ganti tema otomatis tiap hari"
        @toggle="save({ tv_rotate: rotate ? 0 : 1 })"
      />
    </div>
    <p class="mt-3 text-sm text-ink/70">
      TV yang sedang menyala berganti sendiri dalam sekitar 10 detik.
    </p>
  </KitPanel>
</template>
