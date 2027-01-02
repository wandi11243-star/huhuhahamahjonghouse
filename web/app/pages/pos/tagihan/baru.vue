<script setup lang="ts">
import type { MenuProduct } from '~/components/PosMenuPicker.vue'
import type { OptionLine } from '~/components/OptionSheet.vue'
import type { CartLine } from '~/utils/cart'
import { addToCart, cartCount, cartItems, cartTotal } from '~/utils/cart'
import { rupiah } from '~/utils/format'
import { ORDER_TYPE } from '~/utils/vendor'

definePageMeta({ layout: 'pos', middleware: 'staff' })

/** Pesanan untuk tamu yang tidak menyewa meja. Tagihannya baru dibuat setelah menunya dipilih. */
const { get, post } = useApi()
const { staffStatus } = useSession()
const noMenu = computed(() => featureList(staffStatus.value?.features_off).includes('menu'))
const products = ref<MenuProduct[] | null>(null)
const cart = ref<CartLine[]>([])
const name = ref('')
const type = ref('sini')
const opt = ref<MenuProduct | null>(null)
const showCart = ref(false)
const busy = ref(false)
const err = ref('')
const nameBox = useTemplateRef<HTMLInputElement>('nameBox')
const count = computed(() => cartCount(cart.value))
const total = computed(() => cartTotal(cart.value))

onMounted(async () => {
  try {
    products.value = (await get<{ products: MenuProduct[] }>('/pos/products')).products
  }
  catch (e) {
    err.value = (e as Error).message
  }
})
function pick(p: MenuProduct): void {
  if (p.options.length) {
    opt.value = p
  }
  else {
    cart.value = addToCart(cart.value, p)
  }
}
function addOptioned(l: OptionLine): void {
  if (opt.value) {
    cart.value = addToCart(cart.value, opt.value, l)
  }
  opt.value = null
}
async function save(): Promise<void> {
  if (busy.value || !count.value) return
  if (name.value.trim().length < 2) {
    err.value = 'Isi nama atau tempat duduknya dulu, supaya pesanannya tidak tertukar.'
    showCart.value = false
    nameBox.value?.focus()
    nameBox.value?.scrollIntoView({ block: 'center' })
    return
  }
  busy.value = true
  err.value = ''
  try {
    const r = await post<{ bill_id: number }>('/pos/orders', { name: name.value.trim(), type: type.value, items: cartItems(cart.value) })
    await navigateTo(`/pos/tagihan/${r.bill_id}`, { replace: true })
  }
  catch (e) {
    err.value = (e as Error).message
    showCart.value = false
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <KitTitle sub="Untuk tamu yang hanya makan atau minum, tanpa menyewa meja.">
      Pesanan tanpa meja
      <template #right>
        <NuxtLink
          to="/pos/meja"
          class="btn btn-soft"
        >
          Kembali
        </NuxtLink>
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <KitEmpty v-if="noMenu">
      Menu sedang dimatikan di Pengaturan, Menu yang tampil.
    </KitEmpty>
    <div
      v-else
      class="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]"
    >
      <div class="min-w-0 space-y-4">
        <section class="grid grid-cols-1 gap-4 rounded-2xl bg-white p-4 sm:grid-cols-2">
          <KitField label="1. Nama atau tempat duduk">
            <input
              ref="nameBox"
              v-model="name"
              class="field"
              maxlength="40"
              placeholder="Misalnya Andi, atau sofa depan"
            >
          </KitField>
          <fieldset>
            <legend class="mb-2 text-sm font-semibold">
              2. Makan di mana
            </legend>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="(t, k) in ORDER_TYPE"
                :key="k"
                type="button"
                class="btn px-2"
                :class="type === k ? 'btn-main' : 'btn-soft'"
                :aria-pressed="type === k"
                @click="type = k"
              >
                {{ t }}
              </button>
            </div>
          </fieldset>
        </section>
        <h2 class="font-bold">
          3. Pilih menu
        </h2>
        <KitSkel
          v-if="!products && !err"
          kind="cards"
          :count="6"
        />
        <PosMenuPicker
          v-if="products"
          :products="products"
          @pick="pick"
        />
      </div>

      <aside class="sticky top-20 hidden rounded-2xl bg-white p-4 lg:block">
        <h2 class="text-lg font-bold">
          Pesanan
        </h2>
        <p
          v-if="!count"
          class="py-4 text-sm text-ink/60"
        >
          Belum ada. Ketuk menu untuk menambah.
        </p>
        <CartLines
          v-model="cart"
          :disabled="busy"
        />
        <KitRow
          k="Total"
          :v="rupiah(total)"
          strong
        />
        <button
          type="button"
          class="btn btn-main mt-2 w-full py-3"
          :disabled="busy || !count"
          @click="save"
        >
          {{ busy ? 'Memproses…' : 'Simpan pesanan' }}
        </button>
      </aside>
    </div>

    <PosBottomBar v-if="!noMenu">
      <CartLines
        v-if="showCart && count"
        v-model="cart"
        class="scroll-thin mb-2 max-h-[45vh] overflow-y-auto"
        :disabled="busy"
      />
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-2 text-left"
          :disabled="!count"
          :aria-expanded="showCart"
          @click="showCart = !showCart"
        >
          <span class="min-w-0">
            <span class="block text-xs text-ink/70">{{ count ? `${count} item, ${showCart ? 'tutup' : 'lihat'}` : 'Belum ada pesanan' }}</span>
            <b class="num text-xl">{{ rupiah(total) }}</b>
          </span>
          <UIcon
            v-if="count"
            :name="showCart ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'"
            class="size-5 shrink-0"
          />
        </button>
        <button
          type="button"
          class="btn btn-main py-3"
          :disabled="busy || !count"
          @click="save"
        >
          {{ busy ? 'Memproses…' : 'Simpan pesanan' }}
        </button>
      </div>
    </PosBottomBar>

    <OptionSheet
      v-if="opt"
      :product="opt"
      @close="opt = null"
      @add="addOptioned"
    />
  </div>
</template>
