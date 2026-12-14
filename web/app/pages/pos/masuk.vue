<script setup lang="ts">
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: false })

const route = useRoute()
const { post } = useApi()
const { staffStatus, staff, loadStaff, staffSetup } = useSession()
const { logo, name } = useVenue()
const form = reactive({ username: '', password: '' })
const show = ref(false)
const setup = reactive({ name: '', phone: '', username: '', password: '', pin: '', setup_key: '' })
const error = ref('')
const busy = ref(false)

const venueName = computed(() => staffStatus.value?.venue || name.value)

function safeNext(): string {
  const n = String(route.query.next ?? '/pos')
  return n.startsWith('/pos') && !n.startsWith('//') ? n : '/pos'
}

onMounted(async () => {
  await loadStaff()
  if (staff.value) {
    await navigateTo(safeNext(), { replace: true })
  }
})

const digits = (v: string): string => v.replace(/\D/g, '').slice(0, 6)

async function submit(): Promise<void> {
  error.value = ''
  busy.value = true
  try {
    if (staffStatus.value?.needs_setup) {
      await staffSetup({ name: setup.name, username: setup.username, password: setup.password, pin: setup.pin, phone: setup.phone || undefined, setup_key: setup.setup_key || undefined })
    }
    else {
      await post('/staff/login', { ...form })
      await loadStaff()
    }
    await navigateTo(safeNext(), { replace: true })
  }
  catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Terjadi kesalahan. Coba lagi.'
    form.password = ''
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-festive grid lg:grid-cols-2">
    <div class="hidden lg:flex flex-col justify-between p-10 text-tile">
      <p class="font-display text-xl font-bold text-tile/80">
        {{ venueName }}
      </p>
      <div>
        <img
          :src="logo"
          :alt="venueName"
          class="w-80 max-w-full h-auto mb-6 drop-shadow-[0_10px_24px_rgba(0,0,0,.4)]"
        >
        <h1 class="text-5xl font-extrabold leading-tight">
          Meja, kasir, skor, dan pembukuan dalam satu layar.
        </h1>
        <p class="mt-3 text-tile/80 max-w-md">
          Masuk dengan username dan password. Pemilik bisa membuat akun kasir dan staf lantai di menu Staf.
        </p>
      </div>
      <p class="text-xs text-tile/60">
        Skor hanya untuk peringkat. Tidak ada taruhan.
      </p>
    </div>

    <div class="flex items-center justify-center p-4">
      <form
        class="tile p-6 w-full max-w-sm space-y-3"
        @submit.prevent="submit"
      >
        <img
          :src="logo"
          alt=""
          class="lg:hidden h-28 w-auto mx-auto -mt-2"
        >
        <h2 class="text-3xl font-extrabold">
          {{ staffStatus?.needs_setup ? 'Buat akun pemilik' : 'Masuk staf' }}
        </h2>

        <template v-if="staffStatus?.needs_setup">
          <p class="text-sm">
            Pertama kali dipakai. Akun ini memegang semua pengaturan.
          </p>
          <label class="field-box text-sm font-semibold">
            <span>Nama pemilik</span>
            <input
              v-model="setup.name"
              class="field w-full"
              required
            >
          </label>
          <label class="field-box text-sm font-semibold">
            <span>Nomor HP</span>
            <input
              v-model="setup.phone"
              class="field w-full num"
              inputmode="tel"
            >
          </label>
          <label
            v-if="staffStatus.setup_key_required"
            class="field-box text-sm font-semibold"
          >
            <span>Kunci pemasangan</span>
            <input
              v-model="setup.setup_key"
              class="field w-full"
              type="password"
              autocomplete="off"
              required
            >
          </label>
          <label class="field-box text-sm font-semibold">
            <span>Username</span>
            <input
              v-model="setup.username"
              class="field w-full"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              maxlength="30"
              required
            >
          </label>
          <label class="field-box text-sm font-semibold">
            <span>Password</span>
            <span class="relative block">
              <input
                v-model="setup.password"
                class="field w-full !pr-12"
                :type="show ? 'text' : 'password'"
                autocomplete="new-password"
                required
              >
              <button
                type="button"
                class="absolute inset-y-0 right-0 grid w-12 place-items-center"
                :aria-label="show ? 'Sembunyikan' : 'Tampilkan'"
                @click="show = !show"
              >
                <UIcon
                  :name="show ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                  class="size-5"
                />
              </button>
            </span>
          </label>
          <label class="field-box text-sm font-semibold">
            <span>PIN 6 angka</span>
            <span class="block text-xs font-normal">Untuk menyetujui diskon besar dan pembatalan.</span>
            <input
              :value="setup.pin"
              class="field w-full num tracking-[0.5em] text-center text-xl"
              type="password"
              inputmode="numeric"
              maxlength="6"
              autocomplete="new-password"
              required
              @input="setup.pin = digits(($event.target as HTMLInputElement).value)"
            >
          </label>
        </template>

        <template v-else>
          <label class="field-box text-sm font-semibold">
            <span>Username</span>
            <input
              v-model="form.username"
              class="field w-full"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              maxlength="30"
              required
            >
          </label>
          <label class="field-box text-sm font-semibold">
            <span>Password</span>
            <span class="relative block">
              <input
                v-model="form.password"
                class="field w-full !pr-12"
                :type="show ? 'text' : 'password'"
                autocomplete="current-password"
                required
              >
              <button
                type="button"
                class="absolute inset-y-0 right-0 grid w-12 place-items-center"
                :aria-label="show ? 'Sembunyikan' : 'Tampilkan'"
                @click="show = !show"
              >
                <UIcon
                  :name="show ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                  class="size-5"
                />
              </button>
            </span>
          </label>
        </template>

        <p
          v-if="error"
          role="alert"
          class="rounded-lg bg-red-dot text-white px-3 py-2 text-sm font-semibold"
        >
          {{ error }}
        </p>
        <button
          type="submit"
          class="btn btn-main w-full py-3"
          :disabled="busy"
        >
          {{ busy ? 'Memproses…' : staffStatus?.needs_setup ? 'Buat akun' : 'Masuk' }}
        </button>
      </form>
    </div>
  </main>
</template>
