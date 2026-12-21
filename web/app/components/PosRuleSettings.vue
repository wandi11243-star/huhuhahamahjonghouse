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

const DEALER_TEXT: Record<string, string> = { never: 'Dealer selalu pindah', win: 'Dealer tetap bila menang', win_or_draw: 'Dealer tetap bila menang atau seri' }
/** Aturan bawaan (Orama, HK New, Tarkam Letra) dikunci: hanya bisa dinyalakan atau dimatikan, angkanya tidak bisa diubah. */
const locked = (r: RuleDef): boolean => !r.custom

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
      Aturan bawaan dikunci supaya hitungannya selalu sama. Untuk aturan rumah dengan angka lain, buat aturan baru di bawah.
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
          <span
            v-if="locked(r)"
            class="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-xs"
          >
            <span class="inline-flex items-center gap-1 rounded-full bg-pos px-2 py-0.5 font-semibold">
              <UIcon
                name="i-lucide-lock"
                class="size-3.5"
              /> Aturan bawaan, tidak bisa diubah
            </span>
            <span
              v-if="r.hands > 0"
              class="text-ink/70"
            >{{ DEALER_TEXT[r.dealerStays] }}</span>
          </span>
          <span
            v-else
            class="mt-1.5 inline-block rounded-full bg-[#e2f0e6] px-2 py-0.5 text-xs font-semibold text-felt"
          >Buatan sendiri, ubah di bawah</span>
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
