<script setup lang="ts">
import { rupiah } from '~/utils/format'

interface Choice { name: string, price: number }
interface OptionGroup { name: string, required: boolean, multi: boolean, choices: Choice[] }
export interface OptionProduct { id: number, name: string, description?: string | null, price: number, options: OptionGroup[] }
export interface OptionLine { options: Record<string, string[]>, qty: number, note: string, price: number }

const props = defineProps<{ product: OptionProduct }>()
const emit = defineEmits<{ close: [], add: [line: OptionLine] }>()

const chosen = ref<Record<string, string[]>>({})
const qty = ref(1)
const note = ref('')
const extra = computed(() => props.product.options.reduce((a, g) => a + (chosen.value[g.name] ?? []).reduce((x, n) => x + (g.choices.find(ch => ch.name === n)?.price ?? 0), 0), 0))
const ready = computed(() => props.product.options.every(g => !g.required || (chosen.value[g.name] ?? []).length > 0))
function choose(g: OptionGroup, n: string): void {
  const cur = chosen.value[g.name] ?? []
  chosen.value = { ...chosen.value, [g.name]: g.multi ? (cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n]) : [n] }
}
const confirm = (): void => emit('add', { options: chosen.value, qty: qty.value, note: note.value, price: props.product.price + extra.value })
</script>

<template>
  <AppSheet
    :title="product.name"
    :sub="product.description ?? undefined"
    @close="emit('close')"
  >
    <fieldset
      v-for="g in product.options"
      :key="g.name"
      class="mb-4"
    >
      <legend class="mb-2 font-bold">
        {{ g.name }} <span class="text-xs font-normal text-ink/60">{{ g.required ? 'wajib pilih' : 'boleh lebih dari satu' }}</span>
      </legend>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="ch in g.choices"
          :key="ch.name"
          class="rounded-full border-2 px-4 py-2 font-semibold"
          :class="(chosen[g.name] ?? []).includes(ch.name) ? 'border-felt bg-felt text-tile' : 'border-pos'"
          @click="choose(g, ch.name)"
        >
          {{ ch.name }}<template v-if="ch.price">
            +{{ rupiah(ch.price) }}
          </template>
        </button>
      </div>
    </fieldset>
    <label class="mb-4 block">
      <span class="font-bold">Catatan</span>
      <input
        v-model="note"
        class="mt-1 w-full rounded-xl border-2 border-pos px-3 py-2"
        placeholder="Misalnya tanpa es batu"
        maxlength="60"
      >
    </label>
    <div class="flex items-center justify-center gap-4">
      <button
        class="grid size-11 place-items-center rounded-full bg-pos"
        aria-label="Kurangi"
        @click="qty = Math.max(1, qty - 1)"
      >
        <UIcon name="i-lucide-minus" />
      </button>
      <b class="num w-8 text-center text-2xl">{{ qty }}</b>
      <button
        class="grid size-11 place-items-center rounded-full bg-pos"
        aria-label="Tambah"
        @click="qty = Math.min(10, qty + 1)"
      >
        <UIcon name="i-lucide-plus" />
      </button>
    </div>
    <template #footer>
      <UButton
        block
        size="xl"
        :disabled="!ready"
        @click="confirm"
      >
        Tambah {{ qty }} · {{ rupiah((product.price + extra) * qty) }}
      </UButton>
    </template>
  </AppSheet>
</template>
