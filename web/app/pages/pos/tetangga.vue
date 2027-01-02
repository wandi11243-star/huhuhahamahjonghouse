<script setup lang="ts">
import { jam, rupiah, tanggal } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Partner { id?: number, name: string, phone: string, commission_pct: number | string, gross?: number, commission?: number, payable?: number }
interface Settlement { id: number, name: string, paid: number, method: string, occurred_at: string }
interface Overview { partners: Required<Partner>[], history: Settlement[] }

const { post } = useApi()
const { data, reload } = usePoll<Overview>('/pos/partners', 15000)
const err = ref('')
const edit = ref<Partner | null>(null)
const busy = ref(false)
const route = useRoute()
const router = useRouter()
const settle = ref<Required<Partner> | null>(null)

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
    await reload()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const pay = (method: 'tunai' | 'bank') => act(async () => {
  await post(`/pos/partners/${settle.value!.id}/settle`, { method })
  settle.value = null
})
function open(p: Partner): void {
  err.value = ''
  edit.value = { ...p, commission_pct: Number(p.commission_pct) }
}
async function save(): Promise<void> {
  const e = edit.value!
  busy.value = true
  await act(async () => {
    await post('/pos/partners', { id: e.id, name: e.name, phone: e.phone || undefined, commission_pct: Number(e.commission_pct) })
    edit.value = null
  })
  busy.value = false
  // Datang dari tombol Isi nomor WA di pesanan: kembali ke pesanan itu.
  if (!edit.value && route.query.ubah && window.history.state?.back) router.back()
}
// Tombol Isi nomor WA di pesanan langsung membuka tetangga yang dimaksud.
const stop = watch(data, (d) => {
  if (!d) return
  const p = d.partners.find(x => String(x.id) === route.query.ubah)
  if (p) open(p)
  nextTick(() => stop())
}, { immediate: true })
</script>

<template>
  <div>
    <KitTitle>
      Tetangga
      <template #right>
        <button
          class="btn btn-main"
          @click="open({ name: '', phone: '', commission_pct: 10 })"
        >
          Tambah tetangga
        </button>
      </template>
    </KitTitle>
    <KitErr :msg="edit ? '' : err" />
    <p class="mb-5 rounded-xl bg-white p-3 text-sm">
      Kirim pesanan dan rekap harian ke tetangga lewat WA dari <NuxtLink
        to="/pos/pesanan?bagian=rekap"
        class="font-semibold underline"
      >Pesanan &amp; dapur, Rekap tetangga</NuxtLink>. Supaya tombol WA muncul, isi dulu nomornya: tekan <b>Isi nomor WA</b> di kartu tetangga.
    </p>
    <h2 class="text-xl font-bold mb-2">
      Setoran
    </h2>
    <p class="text-sm mb-2">
      Saldo dihitung dari tagihan yang sudah lunas dan belum disetor.
    </p>
    <KitSkel
      v-if="!data"
      :count="3"
    />
    <ul
      v-else
      class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
    >
      <li
        v-for="p in data.partners"
        :key="p.id"
        class="flex flex-col rounded-2xl bg-white p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="break-words text-lg font-bold leading-tight">
              {{ p.name }}
            </p>
            <p
              class="num text-sm"
              :class="p.phone ? 'text-ink/70' : 'font-semibold text-red-dot'"
            >
              {{ p.phone || 'Nomor WA belum diisi' }}
            </p>
          </div>
          <button
            type="button"
            class="btn btn-sm shrink-0"
            :class="p.phone ? 'btn-line' : 'btn-main'"
            @click="open(p)"
          >
            {{ p.phone ? 'Ubah' : 'Isi nomor WA' }}
          </button>
        </div>
        <div class="mt-2 flex-1">
          <KitRow
            k="Penjualan"
            :v="rupiah(p.gross)"
          />
          <KitRow
            :k="`Bagian kita ${Number(p.commission_pct)}%`"
            :v="rupiah(p.commission)"
          />
          <KitRow
            k="Harus disetor"
            :v="rupiah(p.payable)"
            strong
          />
        </div>
        <button
          type="button"
          :disabled="!p.gross"
          class="btn btn-gold mt-2 w-full"
          @click="settle = p"
        >
          Catat setor
        </button>
      </li>
    </ul>

    <KitPanel
      v-if="data?.history.length"
      title="Riwayat setor"
      class="mt-5"
    >
      <ul class="text-sm">
        <li
          v-for="h in data.history"
          :key="h.id"
          class="flex justify-between py-1"
        >
          <span>{{ tanggal(h.occurred_at) }} {{ jam(h.occurred_at) }}, {{ h.name }}</span>
          <span class="num">{{ rupiah(h.paid) }} {{ h.method === 'bank' ? 'transfer' : 'tunai' }}</span>
        </li>
      </ul>
    </KitPanel>

    <KitModal
      v-if="settle"
      :title="`Setor ke ${settle.name}`"
      @close="settle = null"
    >
      <div class="space-y-3">
        <div class="rounded-xl bg-pos p-3 text-sm space-y-1">
          <p class="flex justify-between">
            <span>Penjualan makanan</span><b class="num">{{ rupiah(settle.gross) }}</b>
          </p>
          <p class="flex justify-between">
            <span>Komisi Huhu Haha {{ Number(settle.commission_pct) }}%</span><b class="num">-{{ rupiah(settle.commission) }}</b>
          </p>
          <p class="flex justify-between text-lg">
            <span>Dibayar ke tetangga</span><b class="num">{{ rupiah(settle.payable) }}</b>
          </p>
        </div>
        <p class="text-sm">
          Bayar dari mana?
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            class="btn btn-main"
            @click="pay('tunai')"
          >
            Kas tunai
          </button>
          <button
            class="btn btn-main"
            @click="pay('bank')"
          >
            Transfer bank
          </button>
        </div>
        <p class="text-xs">
          Tercatat sebagai pelunasan utang ke tetangga di pembukuan.
        </p>
      </div>
    </KitModal>

    <KitModal
      v-if="edit"
      :title="edit.id ? 'Ubah tetangga' : 'Tambah tetangga'"
      @close="edit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <KitField label="Nama">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField
          label="Nomor WhatsApp"
          hint="Pesanan dan rekap harian dikirim ke nomor ini."
        >
          <input
            v-model="edit.phone"
            class="field num"
            inputmode="tel"
            placeholder="0812 3456 7890"
          >
        </KitField>
        <KitField label="Komisi untuk Huhu Haha (%)">
          <input
            v-model="edit.commission_pct"
            class="field num"
            inputmode="decimal"
          >
        </KitField>
        <button
          type="button"
          class="btn btn-main w-full"
          :disabled="busy"
          @click="save"
        >
          {{ busy ? 'Memproses…' : 'Simpan' }}
        </button>
      </div>
    </KitModal>
  </div>
</template>
