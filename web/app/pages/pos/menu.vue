<script setup lang="ts">
import { rupiah, tanggal } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface Choice { name: string, price?: number }
interface OptionGroup { name: string, required: number, multi: number, choices: Choice[] }
interface Product {
  id?: number
  name: string
  category: string
  price: number
  cost: number
  stock: number
  low_stock: number
  sold_out: boolean | number
  station: string
  description: string
  icon: string
  photo?: string | null
  partner_id: number | string | null
  partner_name?: string | null
  options: OptionGroup[]
}
interface Category { name: string }
interface Purchase { id: number, at: string, name: string, qty: number, total: number, unit_cost: number, supplier: string | null, method: string, staff_name: string | null }

const ICONS = ['', 'kopi', 'teh', 'jahe', 'jamu', 'jeruk', 'air', 'camilan', 'bakso', 'nasi', 'kebab', 'sate']
const blank = (): Product => ({ name: '', category: 'Hangat', price: 0, cost: 0, stock: 0, low_stock: 5, sold_out: false, station: 'bar', description: '', icon: '', partner_id: '', options: [] })

const { get, post } = useApi()
const products = ref<Product[]>([])
const categories = ref<Category[]>([])
const partners = ref<{ id: number, name: string }[]>([])
const buys = ref<Purchase[]>([])
const loaded = ref(false)
const tab = ref<'kita' | 'tetangga' | 'belanja'>('kita')
const err = ref('')
const busy = ref(false)
const msg = ref('')

const edit = ref<Product | null>(null)
const buy = ref<{ product_id: number | string, qty: string, total: string, method: string, supplier: string } | null>(null)
const adj = ref<{ id: number, name: string, stock: number, cost: number, qty: string, reason: string } | null>(null)

async function load(): Promise<void> {
  const [m, p, b] = await Promise.all([
    get<{ products: Product[], categories: Category[] }>('/pos/products'),
    get<{ partners: { id: number, name: string }[] }>('/pos/partners'),
    get<Purchase[]>('/pos/purchases'),
  ])
  products.value = m.products
  categories.value = m.categories
  partners.value = p.partners
  buys.value = b
  if (!loaded.value && !m.products.some(x => !x.partner_id) && m.products.length) {
    tab.value = 'tetangga'
  }
  loaded.value = true
}
onMounted(load)

const own = computed(() => products.value.filter(p => !p.partner_id))
const others = computed(() => products.value.filter(p => p.partner_id))
const low = computed(() => own.value.filter(p => p.stock <= p.low_stock))
const value = computed(() => own.value.reduce((a, p) => a + Math.max(0, p.stock) * p.cost, 0))

async function act(fn: () => Promise<unknown>, ok: string): Promise<void> {
  busy.value = true
  err.value = ''
  msg.value = ''
  try {
    await fn()
    edit.value = null
    buy.value = null
    adj.value = null
    msg.value = ok
    await load()
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = false
  }
}

function openBuy(id?: number): void {
  err.value = ''
  msg.value = ''
  buy.value = { product_id: id ?? own.value[0]?.id ?? '', qty: '', total: '', method: 'tunai', supplier: '' }
}
function openAdj(p: Product): void {
  err.value = ''
  msg.value = ''
  adj.value = { id: p.id as number, name: p.name, stock: p.stock, cost: p.cost, qty: '', reason: 'Terbuang' }
}
function openEdit(p: Product): void {
  err.value = ''
  msg.value = ''
  edit.value = JSON.parse(JSON.stringify({ ...p, partner_id: p.partner_id ?? '', options: p.options ?? [] }))
}

const soldOut = (p: Product) => act(() => post(`/pos/products/${p.id}/soldout`, { sold_out: !p.sold_out }), 'Status diubah')
const num = (s: string | number): number => Number(String(s).replace(/\D/g, '')) || 0
const saveBuy = () => act(() => post('/pos/purchases', { ...buy.value, product_id: Number(buy.value?.product_id), qty: num(buy.value?.qty ?? ''), total: num(buy.value?.total ?? '') }), 'Belanja tercatat dan stok bertambah.')
const saveAdj = () => act(() => post(`/pos/products/${adj.value?.id}/stock`, { qty: Number(adj.value?.qty), reason: adj.value?.reason }), 'Stok dikoreksi.')
const saveEdit = () => act(() => {
  const e = edit.value as Product
  return post('/pos/products', { ...e, id: e.id || undefined, partner_id: e.partner_id || null, price: num(e.price), cost: num(e.cost), low_stock: num(e.low_stock) })
}, 'Produk disimpan.')
const hide = () => act(() => post('/pos/products', { ...edit.value, partner_id: edit.value?.partner_id || null, active: false }), 'Produk dihapus dari menu.')

function addGroup(): void {
  edit.value?.options.push({ name: '', required: 1, multi: 0, choices: [{ name: '' }, { name: '' }] })
}
</script>

<template>
  <div>
    <KitTitle :sub="`Nilai persediaan ${rupiah(value)}`">
      Menu dan stok
      <template #right>
        <button
          class="btn btn-gold"
          @click="openBuy()"
        >
          <UIcon
            name="i-lucide-package-plus"
            class="size-4"
          /> Catat belanja
        </button>
        <button
          class="btn btn-main"
          @click="err = ''; edit = blank()"
        >
          Tambah produk
        </button>
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <KitErr
      :msg="msg"
      ok
    />
    <p
      v-if="low.length"
      class="rounded-xl bg-red-dot/10 border-2 border-red-dot p-3 text-sm mb-4"
    >
      <b>Stok menipis:</b> {{ low.map(p => `${p.name} (${p.stock})`).join(', ') }}. Belanja dulu sebelum jam ramai.
    </p>
    <KitTabs
      v-model="tab"
      :items="([['kita', 'Minuman kita'], ['tetangga', 'Makanan tetangga'], ['belanja', 'Riwayat belanja']] as const)"
    />

    <KitSkel
      v-if="!loaded"
      :count="6"
    />
    <div
      v-if="loaded && tab === 'kita'"
      class="bg-white rounded-2xl overflow-x-auto"
    >
      <table class="w-full text-sm">
        <thead>
          <tr class="text-left">
            <th class="p-3">
              Produk
            </th>
            <th class="p-3">
              Kategori
            </th>
            <th class="p-3 text-right">
              Harga
            </th>
            <th class="p-3 text-right">
              HPP
            </th>
            <th class="p-3 text-right">
              Margin
            </th>
            <th class="p-3 text-right">
              Stok
            </th>
            <th class="p-3" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="p in own"
            :key="p.id"
            class="border-t border-pos"
          >
            <td class="p-3">
              <div class="flex items-center gap-2">
                <ProductArt
                  :p="p"
                  :size="34"
                />
                <span><b>{{ p.name }}</b><span
                  v-if="p.options?.length"
                  class="block text-xs text-ink/60"
                >{{ p.options.map(o => o.name).join(', ') }}</span></span>
              </div>
            </td>
            <td class="p-3">
              {{ p.category }}<span class="block text-xs text-ink/60">{{ p.station === 'dapur' ? 'Dapur' : 'Bar' }}</span>
            </td>
            <td class="p-3 text-right num">
              {{ rupiah(p.price) }}
            </td>
            <td class="p-3 text-right num">
              {{ rupiah(p.cost) }}
            </td>
            <td class="p-3 text-right num">
              {{ p.price ? Math.round((p.price - p.cost) / p.price * 100) : 0 }}%
            </td>
            <td
              class="p-3 text-right num"
              :class="{ 'text-red-dot font-bold': p.stock <= p.low_stock }"
            >
              {{ p.stock }}
            </td>
            <td class="p-3 text-right whitespace-nowrap">
              <button
                class="mr-1.5 align-middle"
                @click="soldOut(p)"
              >
                <KitPill
                  v-if="p.sold_out"
                  tone="red"
                >
                  Habis
                </KitPill>
                <span
                  v-else
                  class="btn btn-xs btn-line"
                >Tandai habis</span>
              </button>
              <button
                class="btn btn-xs btn-line mr-1.5"
                @click="openBuy(p.id)"
              >
                Belanja
              </button>
              <button
                class="btn btn-xs btn-line mr-1.5"
                @click="openAdj(p)"
              >
                Koreksi
              </button>
              <button
                class="btn btn-xs btn-line"
                @click="openEdit(p)"
              >
                Ubah
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="loaded && tab === 'tetangga'"
      class="bg-white rounded-2xl overflow-x-auto"
    >
      <table class="w-full text-sm">
        <thead>
          <tr class="text-left">
            <th class="p-3">
              Produk
            </th>
            <th class="p-3">
              Tetangga
            </th>
            <th class="p-3 text-right">
              Harga
            </th>
            <th class="p-3" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="p in others"
            :key="p.id"
            class="border-t border-pos"
          >
            <td class="p-3">
              <div class="flex items-center gap-2">
                <ProductArt
                  :p="p"
                  :size="34"
                /><b>{{ p.name }}</b>
              </div>
            </td>
            <td class="p-3">
              {{ p.partner_name }}
            </td>
            <td class="p-3 text-right num">
              {{ rupiah(p.price) }}
            </td>
            <td class="p-3 text-right whitespace-nowrap">
              <button
                class="mr-1.5 align-middle"
                @click="soldOut(p)"
              >
                <KitPill
                  v-if="p.sold_out"
                  tone="red"
                >
                  Habis
                </KitPill>
                <span
                  v-else
                  class="btn btn-xs btn-line"
                >Tandai habis</span>
              </button>
              <button
                class="btn btn-xs btn-line"
                @click="openEdit(p)"
              >
                Ubah
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="p-3 text-xs">
        Makanan tetangga tidak memakai stok. Uangnya dicatat sebagai titipan sampai disetor.
      </p>
    </div>

    <KitPanel
      v-if="loaded && tab === 'belanja'"
      title="50 belanja terakhir"
    >
      <ul class="text-sm">
        <li
          v-for="b in buys"
          :key="b.id"
          class="flex justify-between gap-3 py-1.5 border-t border-pos first:border-0"
        >
          <span>{{ tanggal(b.at) }}, {{ b.name }} {{ b.qty }} porsi{{ b.supplier ? ` dari ${b.supplier}` : '' }}, {{ b.method === 'bank' ? 'transfer' : 'tunai' }}, oleh {{ b.staff_name }}</span>
          <span class="num shrink-0">{{ rupiah(b.total) }} <span class="text-xs">({{ rupiah(b.unit_cost) }}/porsi)</span></span>
        </li>
        <li v-if="!buys.length">
          Belum ada belanja tercatat.
        </li>
      </ul>
    </KitPanel>

    <KitModal
      v-if="buy"
      title="Catat belanja bahan"
      @close="buy = null"
    >
      <div class="space-y-3">
        <KitErr :msg="err" />
        <KitField label="Untuk minuman">
          <select
            v-model="buy.product_id"
            class="field"
          >
            <option
              v-for="p in own"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }} (stok {{ p.stock }})
            </option>
          </select>
        </KitField>
        <KitField
          label="Cukup untuk berapa porsi"
          hint="Contoh: 1 kg jahe dan gula untuk kira-kira 40 gelas, isi 40."
        >
          <input
            :value="buy.qty"
            class="field num"
            inputmode="numeric"
            @input="buy.qty = ($event.target as HTMLInputElement).value.replace(/\D/g, '')"
          >
        </KitField>
        <KitField label="Total harga belanja">
          <input
            :value="buy.total ? Number(buy.total).toLocaleString('id-ID') : ''"
            aria-label="Total harga belanja"
            class="field num"
            inputmode="numeric"
            @input="buy.total = ($event.target as HTMLInputElement).value.replace(/\D/g, '')"
          >
        </KitField>
        <p
          v-if="num(buy.qty) > 0 && num(buy.total) > 0"
          class="text-sm"
        >
          Modal per porsi {{ rupiah(num(buy.total) / num(buy.qty)) }}. HPP dirata-rata dengan stok lama.
        </p>
        <KitField label="Toko atau pemasok">
          <input
            v-model="buy.supplier"
            class="field"
          >
        </KitField>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="[k, t] in [['tunai', 'Bayar tunai dari laci'], ['bank', 'Transfer bank']]"
            :key="k"
            class="btn"
            :class="buy.method === k ? 'btn-main' : 'btn-soft'"
            @click="buy.method = k!"
          >
            {{ t }}
          </button>
        </div>
        <button
          class="btn btn-main w-full"
          :disabled="busy"
          @click="saveBuy"
        >
          Simpan belanja
        </button>
      </div>
    </KitModal>

    <KitModal
      v-if="adj"
      :title="`Koreksi stok ${adj.name}`"
      @close="adj = null"
    >
      <div class="space-y-3">
        <KitErr :msg="err" />
        <p class="text-sm">
          Stok tercatat {{ adj.stock }}. Pakai ini untuk barang terbuang atau hasil hitung ulang. Belanja masuk dicatat lewat Catat belanja.
        </p>
        <KitField
          label="Perubahan"
          hint="Minus untuk mengurangi, misalnya -3."
        >
          <input
            v-model="adj.qty"
            class="field num"
          >
        </KitField>
        <KitField label="Alasan">
          <select
            v-model="adj.reason"
            class="field"
          >
            <option
              v-for="r in ['Terbuang', 'Hitung ulang', 'Dipakai karyawan', 'Tumpah']"
              :key="r"
            >
              {{ r }}
            </option>
          </select>
        </KitField>
        <p
          v-if="Number(adj.qty)"
          class="text-sm"
        >
          Nilai {{ rupiah(Math.abs(Number(adj.qty)) * adj.cost) }} dicatat ke akun selisih persediaan.
        </p>
        <button
          class="btn btn-main w-full"
          :disabled="busy"
          @click="saveAdj"
        >
          Simpan koreksi
        </button>
      </div>
    </KitModal>

    <KitModal
      v-if="edit"
      :title="edit.id ? 'Ubah produk' : 'Tambah produk'"
      @close="edit = null"
    >
      <div class="space-y-3">
        <KitErr :msg="err" />
        <KitField label="Nama">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField
          v-if="!edit.id"
          label="Milik"
        >
          <select
            v-model="edit.partner_id"
            class="field"
          >
            <option value="">
              Minuman kita
            </option>
            <option
              v-for="p in partners"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }}
            </option>
          </select>
        </KitField>
        <div class="grid grid-cols-2 gap-2">
          <KitField label="Kategori">
            <input
              v-model="edit.category"
              class="field"
              list="cats"
            >
            <datalist id="cats">
              <option
                v-for="c in categories"
                :key="c.name"
                :value="c.name"
              />
            </datalist>
          </KitField>
          <KitField
            v-if="!edit.partner_id"
            label="Dibuat di"
          >
            <select
              v-model="edit.station"
              class="field"
            >
              <option value="bar">
                Bar
              </option>
              <option value="dapur">
                Dapur
              </option>
            </select>
          </KitField>
        </div>
        <KitField label="Keterangan di menu tamu">
          <input
            v-model="edit.description"
            class="field"
            maxlength="120"
            placeholder="Jahe merah, gula aren"
          >
        </KitField>
        <KitField label="Gambar">
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="k in ICONS"
              :key="k"
              type="button"
              class="rounded-xl p-0.5 border-2"
              :class="edit.icon === k ? 'border-felt' : 'border-transparent'"
              :aria-label="k || 'otomatis'"
              @click="edit.icon = k"
            >
              <ProductArt
                :p="{ ...edit, icon: k }"
                :size="34"
              />
            </button>
          </div>
        </KitField>

        <div class="rounded-xl border-2 border-pos p-3 space-y-3">
          <div class="flex justify-between items-center">
            <b class="text-sm">Pilihan</b>
            <button
              type="button"
              class="btn btn-soft py-1 text-xs"
              @click="addGroup"
            >
              <UIcon
                name="i-lucide-plus"
                class="size-3"
              /> Kelompok
            </button>
          </div>
          <p
            v-if="!edit.options.length"
            class="text-xs text-ink/60"
          >
            Contoh: Gula (normal, sedikit, tanpa), Pedas (level 0 sampai 3), Tambahan (+Rp5.000).
          </p>
          <div
            v-for="(g, i) in edit.options"
            :key="i"
            class="space-y-1.5 border-t border-pos pt-2 first:border-0 first:pt-0"
          >
            <div class="flex gap-2 items-center">
              <input
                v-model="g.name"
                aria-label="Nama kelompok"
                class="field !py-1.5"
                placeholder="Gula"
              >
              <label class="text-xs flex gap-1 whitespace-nowrap"><input
                type="checkbox"
                :checked="!!g.required"
                @change="g.required = ($event.target as HTMLInputElement).checked ? 1 : 0"
              > Wajib</label>
              <label class="text-xs flex gap-1 whitespace-nowrap"><input
                type="checkbox"
                :checked="!!g.multi"
                @change="g.multi = ($event.target as HTMLInputElement).checked ? 1 : 0"
              > Bisa banyak</label>
              <button
                type="button"
                aria-label="Hapus kelompok"
                @click="edit.options.splice(i, 1)"
              >
                <UIcon
                  name="i-lucide-trash-2"
                  class="size-4"
                />
              </button>
            </div>
            <div
              v-for="(ch, k) in g.choices"
              :key="k"
              class="flex gap-2 pl-3"
            >
              <input
                v-model="ch.name"
                aria-label="Pilihan"
                class="field !py-1"
                placeholder="Sedikit"
              >
              <input
                :value="ch.price || ''"
                aria-label="Tambahan harga"
                class="field !py-1 num !w-28"
                inputmode="numeric"
                placeholder="+harga"
                @input="ch.price = num(($event.target as HTMLInputElement).value)"
              >
              <button
                type="button"
                aria-label="Hapus pilihan"
                @click="g.choices.splice(k, 1)"
              >
                <UIcon
                  name="i-lucide-trash-2"
                  class="size-3.5"
                />
              </button>
            </div>
            <button
              type="button"
              class="btn btn-xs btn-line ml-3"
              @click="g.choices.push({ name: '' })"
            >
              Tambah pilihan
            </button>
          </div>
        </div>

        <KitField label="Harga jual">
          <KitMoney
            v-model="(edit.price as number | '')"
            label="Harga jual"
          />
        </KitField>
        <template v-if="!edit.partner_id">
          <KitField
            label="HPP per porsi"
            hint="Terisi otomatis dari belanja. Ubah hanya bila perlu."
          >
            <KitMoney
              v-model="(edit.cost as number | '')"
              label="HPP"
            />
          </KitField>
          <KitField label="Peringatan stok rendah">
            <input
              v-model.number="edit.low_stock"
              class="field num"
              inputmode="numeric"
            >
          </KitField>
        </template>
        <button
          class="btn btn-main w-full"
          :disabled="busy"
          @click="saveEdit"
        >
          Simpan
        </button>
        <button
          v-if="edit.id"
          class="btn btn-soft w-full"
          :disabled="busy"
          @click="hide"
        >
          Hapus dari menu
        </button>
      </div>
    </KitModal>
  </div>
</template>
