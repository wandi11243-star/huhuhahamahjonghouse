<script setup lang="ts">
import { rupiah, tanggal } from '~/utils/format'

/** Riwayat belanja bahan, per halaman. Belanja yang salah bisa dibatalkan: stok dan uangnya dikembalikan. */
interface Purchase { id: number, occurred_at: string, name: string, qty: number, total: number, unit_cost: number, supplier: string | null, method: string, staff_name: string | null, voided_at: string | null, voided_name: string | null, void_reason: string | null }

const emit = defineEmits<{ changed: [] }>()
const { post } = useApi()
const { prompt, withSup } = useSupervisor()
const { rows, meta, page, error, loading, reload } = useList<Purchase>('/pos/purchases')
const cancel = ref<Purchase | null>(null)

async function run(reason: string): Promise<void> {
  await withSup(approval => post(`/pos/purchases/${cancel.value?.id}/void`, { reason, approval }))
  await reload()
  emit('changed')
}
defineExpose({ reload })
</script>

<template>
  <div>
    <KitErr :msg="error" />
    <KitSkel
      v-if="!rows && !error"
      :count="6"
    />
    <KitEmpty v-if="rows && !rows.length">
      Belum ada belanja tercatat.
    </KitEmpty>
    <ul
      v-if="rows?.length"
      class="divide-y divide-pos rounded-2xl bg-white"
      :class="loading ? 'opacity-60' : ''"
    >
      <li
        v-for="b in rows"
        :key="b.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-2 p-4"
      >
        <div
          class="min-w-0 flex-1 basis-52"
          :class="b.voided_at ? 'opacity-60' : ''"
        >
          <p class="font-semibold">
            {{ b.name }}, {{ b.qty }} porsi
          </p>
          <p class="text-sm text-ink/70">
            {{ [tanggal(b.occurred_at), b.supplier ? `dari ${b.supplier}` : '', b.method === 'bank' ? 'transfer' : 'tunai', b.staff_name ? `oleh ${b.staff_name}` : ''].filter(Boolean).join(', ') }}
          </p>
        </div>
        <p
          class="num text-right"
          :class="b.voided_at ? 'line-through opacity-60' : ''"
        >
          <b>{{ rupiah(b.total) }}</b>
          <span class="block text-xs text-ink/70">{{ rupiah(b.unit_cost) }} per porsi</span>
        </p>
        <button
          v-if="!b.voided_at"
          type="button"
          class="btn btn-sm btn-danger"
          @click="cancel = b"
        >
          Batalkan
        </button>
        <p
          v-else
          class="w-full text-sm text-red-dot"
        >
          Dibatalkan{{ b.voided_name ? ` oleh ${b.voided_name}` : '' }}: {{ b.void_reason }}
        </p>
      </li>
    </ul>
    <KitPager
      v-model="page"
      :meta="meta"
      :busy="loading"
      unit="belanja"
    />
    <KitReason
      v-if="cancel"
      :title="`Batalkan belanja ${cancel.name}?`"
      :text="`Stok berkurang ${cancel.qty} porsi dan ${rupiah(cancel.total)} dicatat kembali ke ${cancel.method === 'bank' ? 'bank' : 'laci tunai'}.`"
      yes="Batalkan belanja"
      :options="['Salah input', 'Tercatat dua kali', 'Barang dikembalikan']"
      :run="run"
      @close="cancel = null"
    />
    <SupervisorPrompt
      v-if="prompt"
      :message="prompt.message"
      @ok="prompt.ok"
      @cancel="prompt.cancel"
    />
  </div>
</template>
