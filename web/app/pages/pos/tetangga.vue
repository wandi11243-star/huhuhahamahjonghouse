<script setup lang="ts">
import { jam, rupiah, tanggal } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface Partner { id?: number, name: string, phone: string, commission_pct: number | string, gross?: number, commission?: number, payable?: number }
interface Settlement { id: number, name: string, paid: number, method: string, occurred_at: string }
interface Overview { partners: Required<Partner>[], history: Settlement[] }

const { post } = useApi()
const { data, reload } = usePoll<Overview>('/pos/partners', 15000)
const err = ref('')
const edit = ref<Partner | null>(null)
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
const save = () => act(async () => {
  const e = edit.value!
  await post('/pos/partners', { id: e.id, name: e.name, phone: e.phone || undefined, commission_pct: Number(e.commission_pct) })
  edit.value = null
})
</script>

<template>
  <div>
    <KitTitle>
      Tetangga
      <template #right>
        <button
          class="btn btn-main"
          @click="edit = { name: '', phone: '', commission_pct: 10 }"
        >
          Tambah tetangga
        </button>
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <p class="text-sm mb-5 rounded-xl bg-white p-3">
      Pesanan makanan tetangga sekarang ada di menu <NuxtLink
        to="/pos/pesanan"
        class="underline font-semibold"
      >
        Pesanan &amp; dapur
      </NuxtLink>, tab Tetangga, lengkap dengan tombol kirim WhatsApp.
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
    <div
      v-else
      class="bg-white rounded-2xl overflow-x-auto"
    >
      <table class="w-full text-sm">
        <thead>
          <tr class="text-left">
            <th class="p-3">
              Tetangga
            </th>
            <th class="p-3">
              Komisi
            </th>
            <th class="p-3 text-right">
              Penjualan
            </th>
            <th class="p-3 text-right">
              Bagian kita
            </th>
            <th class="p-3 text-right">
              Disetor
            </th>
            <th class="p-3" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="p in data?.partners"
            :key="p.id"
            class="border-t border-pos"
          >
            <td class="p-3 font-semibold">
              {{ p.name }}
            </td>
            <td class="p-3 num">
              {{ p.commission_pct }}%
            </td>
            <td class="p-3 text-right num">
              {{ rupiah(p.gross) }}
            </td>
            <td class="p-3 text-right num">
              {{ rupiah(p.commission) }}
            </td>
            <td class="p-3 text-right num font-bold">
              {{ rupiah(p.payable) }}
            </td>
            <td class="p-3 text-right whitespace-nowrap">
              <button
                class="btn btn-xs btn-line mr-1.5"
                @click="edit = { ...p }"
              >
                Ubah
              </button>
              <button
                :disabled="!p.gross"
                class="btn btn-gold py-1.5"
                @click="settle = p"
              >
                Catat setor
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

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
            <span>Komisi Huhu Haha {{ settle.commission_pct }}%</span><b class="num">-{{ rupiah(settle.commission) }}</b>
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
      <div class="space-y-3">
        <KitField label="Nama">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField label="Nomor WhatsApp">
          <input
            v-model="edit.phone"
            class="field num"
            inputmode="tel"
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
          class="btn btn-main w-full"
          @click="save"
        >
          Simpan
        </button>
      </div>
    </KitModal>
  </div>
</template>
