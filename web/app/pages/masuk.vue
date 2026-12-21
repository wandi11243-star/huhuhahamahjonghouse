<script setup lang="ts">
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'player' })

const RULES = [
  'Saya berusia 18 tahun ke atas.',
  'Saya bermain tanpa taruhan. Uang, chip bernilai uang, dan catatan utang dilarang.',
  'Skor permainan hanya untuk ranking dan tidak bisa ditukar uang. Poin belanja dan deposit hanya untuk membayar di Huhu Haha.',
  'Saya tidak merokok di dalam ruangan.',
]

const route = useRoute()
const { memberLogin, memberRegister } = useSession()
const { logo, name: venue } = useVenue()
const mode = ref<'masuk' | 'daftar'>(route.query.mode === 'daftar' ? 'daftar' : 'masuk')
const form = reactive({ name: '', nickname: '', phone: '', pin: '', agreed: false })
const error = ref('')
const busy = ref(false)

function safeNext(): string {
  const n = String(route.query.next ?? '/')
  return n.startsWith('/') && !n.startsWith('//') ? n : '/'
}

async function submit(): Promise<void> {
  error.value = ''
  busy.value = true
  try {
    if (mode.value === 'daftar') {
      await memberRegister({ ...form })
    }
    else {
      await memberLogin(form.phone, form.pin)
    }
    await navigateTo(safeNext(), { replace: true })
  }
  catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Terjadi kesalahan. Coba lagi.'
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <div class="pt-8 pb-6 text-center">
      <img
        :src="logo"
        :alt="venue"
        class="mx-auto h-32 w-auto drop-shadow-[0_8px_16px_rgb(var(--tema-rgb)/.25)]"
      >
      <h1 class="mt-4 font-display text-3xl font-extrabold">
        {{ mode === 'daftar' ? 'Daftar member' : 'Masuk member' }}
      </h1>
      <p class="text-sm text-tile/70">
        {{ mode === 'daftar' ? 'Gratis. Skor kamu masuk peringkat.' : 'Pakai nomor HP dan PIN 6 angka.' }}
      </p>
    </div>

    <form
      class="tile p-5 space-y-3"
      @submit.prevent="submit"
    >
      <div
        class="grid grid-cols-2 gap-1 rounded-xl bg-[var(--tema-soft)] p-1"
        role="tablist"
      >
        <button
          v-for="[k, t] in ([['masuk', 'Masuk'], ['daftar', 'Daftar member']] as const)"
          :key="k"
          type="button"
          role="tab"
          :aria-selected="mode === k"
          class="min-h-11 rounded-lg py-2 font-bold"
          :class="mode === k ? 'bg-[var(--tema)] text-white shadow-sm' : 'text-ink'"
          @click="mode = k; error = ''"
        >
          {{ t }}
        </button>
      </div>

      <template v-if="mode === 'daftar'">
        <UFormField label="Nama lengkap">
          <UInput
            v-model="form.name"
            class="w-full"
            autocomplete="name"
            required
          />
        </UFormField>
        <UFormField label="Nama panggilan di ranking">
          <UInput
            v-model="form.nickname"
            class="w-full"
            :maxlength="16"
            required
          />
        </UFormField>
      </template>

      <UFormField label="Nomor HP">
        <UInput
          v-model="form.phone"
          class="w-full num"
          inputmode="tel"
          autocomplete="tel"
          placeholder="0812..."
          required
        />
      </UFormField>
      <UFormField label="PIN 6 angka">
        <UInput
          v-model="form.pin"
          class="w-full num"
          type="password"
          inputmode="numeric"
          :maxlength="6"
          :autocomplete="mode === 'daftar' ? 'new-password' : 'current-password'"
          required
        />
      </UFormField>

      <label
        v-if="mode === 'daftar'"
        class="flex gap-3 rounded-xl bg-[var(--tema-soft)] p-3 text-sm"
      >
        <input
          v-model="form.agreed"
          type="checkbox"
          class="mt-1 size-5 shrink-0 accent-[var(--tema)]"
        >
        <span>
          <b>Saya setuju aturan rumah:</b>
          <ul class="mt-1 list-disc pl-4 space-y-0.5">
            <li
              v-for="r in RULES"
              :key="r"
            >{{ r }}</li>
          </ul>
        </span>
      </label>

      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        :title="error"
        role="alert"
      />
      <UButton
        type="submit"
        block
        size="xl"
        class="min-h-14 justify-center text-lg"
        :loading="busy"
        :label="mode === 'daftar' ? 'Daftar' : 'Masuk'"
      />
      <p
        v-if="mode === 'masuk'"
        class="text-sm text-center"
      >
        Lupa PIN? Minta kasir mengatur ulang.
      </p>
    </form>
  </div>
</template>
