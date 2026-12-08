<script setup lang="ts">
export interface PickedMember {
  id: number
  name: string
  nickname: string
  phone: string
  member_code: string
  avatar?: string | null
  blocked: boolean | number
  balance: number
  points: number
  tier?: { key: string, name: string } | null
}

/** Cari member: nama, HP, kode kartu, atau tempel gantungan NFC di HP Android. Sama dengan versi lama. */
withDefaults(defineProps<{ title?: string }>(), { title: 'Pilih member' })
const emit = defineEmits<{ close: [], pick: [member: PickedMember] }>()
const { get } = useApi()
const q = ref('')
const search = ref<HTMLInputElement | null>(null)
/** Fokus ke kolom cari saat jendela terbuka, pengganti atribut autofocus. */
onMounted(() => search.value?.focus())
const list = ref<PickedMember[]>([])
const err = ref('')
const nfc = ref('')
const hasNfc = import.meta.client && 'NDEFReader' in window
let timer: ReturnType<typeof setTimeout> | undefined

async function load(): Promise<void> {
  try {
    list.value = (await get<PickedMember[]>('/pos/members', { q: q.value })).slice(0, 30)
    err.value = ''
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
onMounted(load)
watch(q, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 200)
})
onBeforeUnmount(() => clearTimeout(timer))

interface NdefRecord { recordType: string, data: BufferSource }
interface NdefReader { scan: () => Promise<void>, onreading: (e: { message: { records: NdefRecord[] } }) => void }
async function readTag(): Promise<void> {
  nfc.value = 'Tempelkan gantungan ke HP ini.'
  try {
    const reader = new (window as unknown as { NDEFReader: new () => NdefReader }).NDEFReader()
    await reader.scan()
    reader.onreading = async (e) => {
      const rec = e.message.records.find(r => r.recordType === 'url')
      const url = rec ? new TextDecoder().decode(rec.data) : ''
      try {
        emit('pick', await get<PickedMember>('/pos/members/lookup', { code: url }))
      }
      catch (x) {
        err.value = (x as Error).message
      }
    }
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <KitModal
    :title="title"
    @close="emit('close')"
  >
    <KitErr :msg="err" />
    <input
      ref="search"
      v-model="q"
      aria-label="Cari member"
      class="field w-full"
      placeholder="Nama, nomor HP, atau kode kartu"
    >
    <button
      v-if="hasNfc"
      type="button"
      class="btn btn-soft w-full mt-2"
      @click="readTag"
    >
      Baca gantungan NFC
    </button>
    <p
      v-if="nfc"
      class="text-sm mt-1"
    >
      {{ nfc }}
    </p>
    <ul class="mt-3 divide-y divide-pos">
      <li
        v-for="m in list"
        :key="m.id"
      >
        <button
          type="button"
          :disabled="!!m.blocked"
          class="w-full text-left py-2.5 disabled:opacity-50"
          @click="emit('pick', m)"
        >
          <KitMemberLine :m="m" />
        </button>
      </li>
      <li
        v-if="!list.length"
        class="text-sm py-2"
      >
        Tidak ada member yang cocok.
      </li>
    </ul>
  </KitModal>
</template>
