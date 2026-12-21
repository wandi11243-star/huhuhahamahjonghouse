<script setup lang="ts">
import { durasi, jam, rupiah } from '~/utils/format'
import type { OptionLine } from '~/components/OptionSheet.vue'

definePageMeta({ layout: false })

interface Choice { name: string, price: number }
interface OptionGroup { name: string, required: boolean, multi: boolean, choices: Choice[] }
interface Product { id: number, name: string, description: string | null, price: number, category: string, icon: string | null, photo: string | null, sold_out: boolean, partner_id: number | null, partner_name: string | null, options: OptionGroup[] }
interface Menu { categories: string[], products: Product[], guest_order: boolean, orders_held?: boolean }
interface BillLine { label: string, rate?: number, minutes?: number, amount: number }
interface Bill {
  running: boolean
  started_at: string
  mode: string
  table: { elapsed: number, remaining_min: number, lines: BillLine[] }
  items: { qty: number, name: string, options: string | null, status: string, price: number }[]
  discount: number
  estimate: number
  at: string
}
interface CartLine { product: Product, options: Record<string, string[]>, qty: number, note: string, price: number }

const route = useRoute()
const router = useRouter()
const code = String(route.params.code)
const { get, post } = useApi()
const { data: bill, reload } = usePoll<Bill>(`/play/bill/${encodeURIComponent(code)}`, 8000)
const menu = ref<Menu | null>(null)
const tab = computed(() => (route.query.tab === 'tagihan' || menu.value?.orders_held ? 'tagihan' : 'pesan'))
const q = ref('')
const cat = ref<string | null>(null)
const cart = ref<CartLine[]>([])
const pick = ref<Product | null>(null)
const msg = ref('')
const err = ref('')
const sending = ref(false)

const STATUS: Record<string, string> = { menunggu: 'Menunggu konfirmasi', baru: 'Diterima', proses: 'Sedang dibuat', siap: 'Siap diantar', diantar: 'Sudah diantar' }

onMounted(async () => {
  try {
    menu.value = await get<Menu>('/play/menu')
  }
  catch (e) {
    err.value = (e as Error).message
  }
})

const products = computed(() => (menu.value?.products ?? []).filter(p => (!q.value || p.name.toLowerCase().includes(q.value.toLowerCase())) && (!cat.value || p.category === cat.value)))
const shown = computed(() => (cat.value ? [cat.value] : (menu.value?.categories ?? [])))
const total = computed(() => cart.value.reduce((a, x) => a + x.price * x.qty, 0))
const byCat = (c: string): Product[] => products.value.filter(p => p.category === c)

function setTab(k: 'pesan' | 'tagihan'): void {
  void router.replace({ query: k === 'pesan' ? {} : { tab: k } })
}
function add(p: Product): void {
  if (sending.value) return
  if (p.options.length) {
    pick.value = p
  }
  else {
    cart.value.push({ product: p, options: {}, qty: 1, note: '', price: p.price })
  }
}
function onAdd(line: OptionLine): void {
  if (pick.value && !sending.value) {
    cart.value.push({ product: pick.value, ...line })
  }
  pick.value = null
}
const optionText = (o: Record<string, string[]>): string => Object.values(o).flat().join(', ')

async function send(): Promise<void> {
  if (sending.value || !cart.value.length) return
  sending.value = true
  err.value = ''
  msg.value = ''
  try {
    await post('/play/order', { code, items: cart.value.map(x => ({ product_id: x.product.id, qty: x.qty, options: x.options, note: x.note })) })
    cart.value = []
    msg.value = 'Pesanan terkirim. Staf mengonfirmasi sebentar lagi.'
    await reload()
    setTab('tagihan')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    sending.value = false
  }
}
async function askBill(): Promise<void> {
  err.value = ''
  msg.value = ''
  try {
    await post('/play/call', { code, kind: 'tagihan' })
    msg.value = 'Kasir sudah diberi tahu. Tagihan segera diantar.'
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <div class="min-h-screen bg-pos text-ink">
    <header class="bg-festive text-tile">
      <div class="mx-auto max-w-xl px-4 pb-5 pt-4">
        <p class="font-display text-xl font-extrabold">
          Huhu Haha
        </p>
        <NuxtLink
          :to="`/m/${code}`"
          class="mt-4 inline-flex items-center gap-1 text-sm font-semibold"
        >
          <UIcon name="i-lucide-arrow-left" /> Kembali ke meja
        </NuxtLink>
        <h1 class="mt-1 text-3xl font-extrabold">
          {{ tab === 'tagihan' ? 'Tagihan meja' : 'Pesan makanan dan minuman' }}
        </h1>
        <div
          v-if="bill?.running"
          class="mt-3 flex items-center justify-between rounded-2xl bg-felt-deep px-4 py-3"
        >
          <span class="text-sm">Perkiraan tagihan sekarang</span>
          <b class="num font-display text-2xl text-gold">{{ rupiah(bill.estimate) }}</b>
        </div>
      </div>
    </header>

    <div class="mx-auto -mt-3 max-w-xl px-4">
      <div
        class="grid gap-1 rounded-full bg-white p-1 shadow-sm"
        :class="menu?.orders_held ? 'grid-cols-2' : 'grid-cols-3'"
      >
        <NuxtLink
          :to="`/m/${code}`"
          class="rounded-full py-2.5 text-center font-semibold"
        >
          Skor
        </NuxtLink>
        <button
          v-if="!menu?.orders_held"
          class="rounded-full py-2.5 font-semibold"
          :class="tab === 'pesan' ? 'bg-felt text-tile' : ''"
          @click="setTab('pesan')"
        >
          Pesan
        </button>
        <button
          class="rounded-full py-2.5 font-semibold"
          :class="tab === 'tagihan' ? 'bg-felt text-tile' : ''"
          @click="setTab('tagihan')"
        >
          Tagihan
        </button>
      </div>

      <div class="mt-3 space-y-2">
        <p
          v-if="err"
          role="alert"
          class="rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
        >
          {{ err }}
        </p>
        <p
          v-if="msg"
          role="status"
          class="rounded-xl bg-jade px-3 py-2 text-sm font-semibold text-white"
        >
          {{ msg }}
        </p>
      </div>

      <div
        v-if="tab === 'pesan' && menu"
        class="pb-40"
      >
        <p
          v-if="!menu.guest_order"
          class="mt-3 rounded-2xl bg-white p-4"
        >
          Pesan dari HP sedang dimatikan. Tekan Panggil staf di halaman meja.
        </p>
        <label class="mt-3 flex items-center gap-2 rounded-2xl bg-white px-4 py-3">
          <UIcon name="i-lucide-search" />
          <input
            v-model="q"
            class="flex-1 bg-transparent outline-none"
            placeholder="Cari menu"
            aria-label="Cari menu"
          >
        </label>
        <div class="no-bar mt-3 flex gap-2 overflow-x-auto pb-1">
          <button
            v-for="c in [null, ...menu.categories]"
            :key="c ?? 'semua'"
            class="whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold"
            :class="cat === c ? 'bg-ink text-tile' : 'bg-white'"
            @click="cat = c"
          >
            {{ c ?? 'Semua' }}
          </button>
        </div>
        <template
          v-for="c in shown"
          :key="c"
        >
          <section
            v-if="byCat(c).length"
            class="mt-5"
          >
            <h2 class="mb-2 text-xl font-bold">
              {{ c }}<span
                v-if="byCat(c)[0]?.partner_name"
                class="text-sm font-normal text-ink/60"
              > dari {{ byCat(c)[0]?.partner_name }}</span>
            </h2>
            <ul class="space-y-2">
              <li
                v-for="p in byCat(c)"
                :key="p.id"
                class="flex gap-3 rounded-2xl bg-white p-3"
                :class="p.sold_out ? 'opacity-55' : ''"
              >
                <div class="min-w-0 flex-1">
                  <b class="block">{{ p.name }}</b>
                  <p
                    v-if="p.description"
                    class="text-sm text-ink/65"
                  >
                    {{ p.description }}
                  </p>
                  <p class="num mt-2 font-bold">
                    {{ rupiah(p.price) }}
                  </p>
                </div>
                <div class="relative shrink-0">
                  <ProductArt :p="p" />
                  <span
                    v-if="p.sold_out"
                    class="absolute inset-x-0 bottom-1 text-center text-xs font-bold text-tile"
                  >Habis</span>
                  <button
                    v-else-if="menu.guest_order"
                    :aria-label="`Tambah ${p.name}`"
                    :disabled="sending"
                    class="absolute -bottom-2 -right-2 grid size-10 place-items-center rounded-full bg-ink text-tile shadow-lg"
                    @click="add(p)"
                  >
                    <UIcon
                      name="i-lucide-plus"
                      class="size-5"
                    />
                  </button>
                </div>
              </li>
            </ul>
          </section>
        </template>
      </div>

      <div
        v-if="tab === 'tagihan'"
        class="pb-24"
      >
        <p
          v-if="!bill?.running"
          class="mt-3 rounded-2xl bg-white p-4"
        >
          Meja ini belum dibuka.
        </p>
        <section
          v-else
          class="mt-3 rounded-2xl bg-white p-4"
        >
          <h2 class="text-xl font-bold">
            Sewa meja
          </h2>
          <p class="text-sm text-ink/60">
            Mulai {{ jam(bill.started_at) }}, {{ durasi(bill.table.elapsed) }} main
          </p>
          <ul class="mt-2 text-sm">
            <li
              v-for="(l, i) in bill.table.lines"
              :key="i"
              class="flex justify-between py-0.5"
            >
              <span>{{ l.label }}<template v-if="l.rate">, {{ durasi(l.minutes ?? 0) }}</template></span><b class="num">{{ rupiah(l.amount) }}</b>
            </li>
          </ul>
          <p
            v-if="bill.mode !== 'terbuka'"
            class="mt-1 text-xs text-ink/60"
          >
            Sisa waktu {{ durasi(Math.max(0, bill.table.remaining_min)) }}. Lewat dari itu dihitung tambahan.
          </p>
          <h2 class="mt-4 text-xl font-bold">
            Makanan dan minuman
          </h2>
          <ul class="mt-1 text-sm">
            <li
              v-for="(i, k) in bill.items"
              :key="k"
              class="flex justify-between gap-2 py-1"
            >
              <span>{{ i.qty }}× {{ i.name }}<template v-if="i.options">, {{ i.options }}</template><span class="block text-xs text-ink/55">{{ STATUS[i.status] ?? i.status }}</span></span><b class="num">{{ rupiah(i.price * i.qty) }}</b>
            </li>
          </ul>
          <p
            v-if="!bill.items.length"
            class="text-sm text-ink/60"
          >
            Belum ada pesanan.
          </p>
          <p
            v-if="bill.discount > 0"
            class="mt-2 flex justify-between text-sm"
          >
            <span>Diskon</span><b class="num">-{{ rupiah(bill.discount) }}</b>
          </p>
          <p class="mt-3 flex justify-between border-t-2 border-pos pt-3 text-xl font-bold">
            <span>Perkiraan total</span><span class="num">{{ rupiah(bill.estimate) }}</span>
          </p>
          <p class="mt-1 text-xs text-ink/60">
            Waktu sewa terus berjalan sampai dibayar. Dihitung {{ jam(bill.at) }}.
          </p>
          <UButton
            block
            size="xl"
            class="mt-4"
            icon="i-lucide-bell-ring"
            @click="askBill"
          >
            Minta tagihan
          </UButton>
        </section>
      </div>
    </div>

    <div
      v-if="tab === 'pesan' && cart.length"
      class="fixed inset-x-0 bottom-0 bg-white p-4 shadow-[0_-8px_24px_rgba(0,0,0,.12)]"
      style="padding-bottom: max(16px, env(safe-area-inset-bottom))"
    >
      <div class="mx-auto max-w-xl">
        <ul class="scroll-thin mb-2 max-h-32 overflow-y-auto text-sm">
          <li
            v-for="(x, i) in cart"
            :key="i"
            class="flex justify-between gap-2 py-0.5"
          >
            <span>{{ x.qty }}× {{ x.product.name }}<template v-if="optionText(x.options)">, {{ optionText(x.options) }}</template></span>
            <button
              class="btn btn-xs btn-danger"
              :disabled="sending"
              @click="cart.splice(i, 1)"
            >
              Hapus
            </button>
          </li>
        </ul>
        <UButton
          block
          size="xl"
          :loading="sending"
          :disabled="sending"
          @click="send"
        >
          {{ sending ? 'Mengirim pesanan…' : `Kirim pesanan · ${rupiah(total)}` }}
        </UButton>
      </div>
    </div>

    <OptionSheet
      v-if="pick"
      :product="pick"
      @close="pick = null"
      @add="onAdd"
    />
  </div>
</template>
