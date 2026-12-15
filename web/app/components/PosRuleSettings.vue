<script setup lang="ts">
import type { RuleDef } from '~/utils/mahjong'

/** Pemilik memilih aturan main yang boleh dipakai di meja dan acara. Aturan utama selalu menyala. */
const props = defineProps<{ value: string | undefined, main: string | undefined }>()
const emit = defineEmits<{ saved: [] }>()
const { post } = useApi()
const { all, reload } = useRules()
const off = ref<string[]>([])
const saving = ref(false)
const err = ref('')
const ok = ref('')

watch(() => props.value, (v) => {
  off.value = (v ?? '').split(',').filter(Boolean)
}, { immediate: true })

const isMain = (key: string): boolean => key === (props.main || 'orama108')
const isOn = (key: string): boolean => isMain(key) || !off.value.includes(key)

const DEALER_OPTIONS = [['never', 'Dealer selalu pindah'], ['win', 'Dealer tetap bila menang'], ['win_or_draw', 'Dealer tetap bila menang atau seri']] as const
/** Aturan bawaan yang punya putaran angin: pilihan dealernya bisa diubah di sini. Aturan buatan diubah di formulirnya. */
const hasDealer = (r: RuleDef): boolean => !r.custom && r.hands > 0

async function setDealer(key: string, mode: string): Promise<void> {
  const map = all.value.filter(hasDealer).map(r => `${r.key}:${r.key === key ? mode : r.dealerStays}`).join(',')
  err.value = ''
  ok.value = ''
  saving.value = true
  try {
    await post('/pos/settings', { rule_dealer: map })
    ok.value = 'Tersimpan.'
    await reload()
    emit('saved')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    saving.value = false
  }
}

async function toggle(key: string): Promise<void> {
  const next = off.value.includes(key) ? off.value.filter(k => k !== key) : [...off.value, key]
  err.value = ''
  ok.value = ''
  saving.value = true
  try {
    await post('/pos/settings', { rules_off: next.filter(k => !isMain(k)).join(',') })
    off.value = next
    ok.value = 'Tersimpan.'
    await reload()
    emit('saved')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <KitPanel
    title="Aturan yang bisa dipilih"
    icon="i-lucide-list-checks"
    tone="green"
  >
    <KitErr :msg="err" />
    <KitErr
      :msg="ok"
      ok
    />
    <p class="text-sm mb-2">
      Aturan yang dimatikan tidak muncul saat memilih aturan di meja, di HP pemain, dan saat membuat acara. Game lama tetap tersimpan.
      Pilihan dealer berlaku juga untuk game yang sedang berjalan.
    </p>
    <ul>
      <li
        v-for="r in all"
        :key="r.key"
        class="flex items-center justify-between gap-4 border-t border-pos py-3 first:border-0"
      >
        <span class="min-w-0 flex-1">
          <b class="block">{{ r.name }}</b>
          <span class="block text-sm text-ink/70">{{ isMain(r.key) ? 'Aturan utama, selalu menyala. Ganti aturan utama di atas untuk mematikannya.' : r.short }}</span>
          <select
            v-if="hasDealer(r)"
            :value="r.dealerStays"
            :aria-label="`Dealer ${r.name}`"
            class="field mt-2 max-w-xs"
            :disabled="saving"
            @change="setDealer(r.key, ($event.target as HTMLSelectElement).value)"
          >
            <option
              v-for="[k, l] in DEALER_OPTIONS"
              :key="k"
              :value="k"
            >
              {{ l }}
            </option>
          </select>
        </span>
        <KitSwitch
          :on="isOn(r.key)"
          :label="r.name"
          :disabled="saving || isMain(r.key)"
          @toggle="toggle(r.key)"
        />
      </li>
    </ul>
  </KitPanel>
</template>
