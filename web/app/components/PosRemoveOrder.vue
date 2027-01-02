<script setup lang="ts">
import { rupiah } from '~/utils/format'
import { REMOVE_REASONS } from '~/utils/vendor'

/** Hapus pesanan yang tidak jadi dibuat. Kalau sudah dibayar, pilih cara mengembalikan uangnya dulu. */
const props = defineProps<{ items: { id: number, name: string, qty: number, price: number }[], paid: boolean }>()
const emit = defineEmits<{ close: [], done: [] }>()
const { post } = useApi()
const { prompt, withSup } = useSupervisor()
const toast = useToast()
const METHODS = [['tunai', 'Tunai dari laci'], ['transfer', 'Transfer'], ['deposit', 'Ke deposit member']] as const
const ids = ref(props.items.map(i => i.id))
const method = ref('')
const ready = computed(() => ids.value.length > 0 && (!props.paid || method.value !== ''))

async function run(reason: string): Promise<void> {
  const { refund } = await withSup(approval => post<{ refund: number }>('/pos/orders/remove', { ids: ids.value, reason, method: props.paid ? method.value : undefined, approval }))
  toast.add({ title: refund ? `Pesanan dihapus. Kembalikan ${rupiah(refund)} ke tamu.` : 'Pesanan dihapus.', color: 'success' })
  emit('done')
}
</script>

<template>
  <div>
    <KitReason
      title="Hapus pesanan?"
      :text="paid ? 'Pesanan ini sudah dibayar. Uangnya dicatat sebagai pengembalian dan perlu persetujuan supervisor.' : 'Pesanan dikeluarkan dari tagihan, tetapi tetap tercatat di rekap dengan alasannya.'"
      yes="Hapus pesanan"
      :options="REMOVE_REASONS"
      :disabled="!ready"
      :run="run"
      @close="emit('close')"
    >
      <ul class="space-y-1.5">
        <li
          v-for="i in items"
          :key="i.id"
        >
          <label class="flex items-center gap-3 rounded-xl bg-pos px-3 py-2.5 text-sm">
            <input
              v-if="items.length > 1"
              v-model="ids"
              type="checkbox"
              class="size-5 shrink-0"
              :value="i.id"
            >
            <span class="min-w-0 flex-1"><b>{{ i.qty }}x</b> {{ i.name }}</span>
            <span class="num">{{ rupiah(i.price * i.qty) }}</span>
          </label>
        </li>
      </ul>
      <fieldset v-if="paid">
        <legend class="mb-2 text-sm font-semibold">
          Uangnya dikembalikan lewat
        </legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="[k, t] in METHODS"
            :key="k"
            type="button"
            class="btn"
            :class="method === k ? 'btn-main' : 'btn-soft'"
            :aria-pressed="method === k"
            @click="method = k"
          >
            {{ t }}
          </button>
        </div>
      </fieldset>
    </KitReason>
    <SupervisorPrompt
      v-if="prompt"
      :message="prompt.message"
      @ok="prompt.ok"
      @cancel="prompt.cancel"
    />
  </div>
</template>
