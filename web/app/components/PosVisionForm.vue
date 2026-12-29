<script setup lang="ts">
/** Key NusaRouter untuk baca ubin dari foto. Key yang tersimpan tidak pernah dikirim balik ke layar. */
interface Vision { on: boolean, balance: number | null, limited: boolean | null }
const { get, post } = useApi()
const v = ref<Vision>()
const key = ref('')
const err = ref('')
const msg = ref('')
const saving = ref(false)

onMounted(async () => {
  try {
    v.value = await get<Vision>('/pos/settings/vision')
  }
  catch (e) {
    err.value = (e as Error).message
  }
})
async function save(k: string): Promise<void> {
  err.value = ''
  msg.value = ''
  saving.value = true
  try {
    v.value = await post<Vision>('/pos/settings/vision', { key: k.trim() })
    key.value = ''
    msg.value = v.value.on ? 'Key tersimpan. Foto yang kurang jelas sekarang dibaca ulang oleh AI.' : 'Baca ulang dengan AI dimatikan. Foto tetap dibaca di HP.'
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
    title="Baca ubin dari foto"
    icon="i-lucide-camera"
    tone="green"
  >
    <KitErr :msg="err" />
    <KitErr
      ok
      :msg="msg"
    />
    <p class="mb-3 text-sm">
      Ubin dibaca langsung di HP tanpa biaya dan tanpa key. Key di bawah hanya untuk membaca ulang foto yang kurang jelas dengan AI berbayar.
    </p>
    <p
      v-if="v"
      class="mb-3 font-semibold"
    >
      Baca ulang dengan AI: {{ v.on ? 'menyala' : 'belum menyala' }}<template v-if="v.balance !== null">
        . Sisa saldo ${{ v.balance.toFixed(2) }}
      </template>
    </p>
    <p
      v-if="v?.limited === false"
      class="mb-3 rounded-xl bg-gold/20 p-3 text-sm"
    >
      Key ini belum punya batas biaya. Pasang batasnya di NusaRouter supaya pemakaian tidak melebihi yang Anda mau.
    </p>
    <form
      class="space-y-3"
      @submit.prevent="save(key)"
    >
      <KitField
        :label="v?.on ? 'Ganti API key NusaRouter' : 'API key NusaRouter'"
        hint="Dari nusarouter.com, menu API Keys. Disimpan terenkripsi dan tidak ditampilkan lagi."
      >
        <input
          v-model="key"
          type="password"
          autocomplete="off"
          class="field"
          placeholder="sk-..."
        >
      </KitField>
      <div class="flex flex-wrap gap-2">
        <button
          class="btn btn-main"
          :disabled="saving || !key.trim()"
        >
          Simpan key
        </button>
        <button
          v-if="v?.on"
          type="button"
          class="btn btn-line"
          :disabled="saving"
          @click="save('')"
        >
          Matikan
        </button>
      </div>
    </form>
    <p class="mt-3 text-sm text-ink/70">
      Dipakai untuk aturan Poin 108. Batasnya 10 foto per orang tiap 10 menit, dan 300 foto per hari untuk semua orang.
    </p>
  </KitPanel>
</template>
