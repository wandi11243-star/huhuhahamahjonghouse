<script setup lang="ts">
/** Item di luar menu: sewa kartu, titipan, dan sejenisnya. */
const props = defineProps<{ add: (item: { name: string, price: number, qty: number }) => Promise<unknown> }>()
const name = ref('')
const price = ref<number | ''>('')
const qty = ref(1)

async function save(): Promise<void> {
  if (await props.add({ name: name.value, price: Number(price.value), qty: qty.value || 1 })) {
    name.value = ''
    price.value = ''
    qty.value = 1
  }
}
</script>

<template>
  <div class="space-y-3">
    <p class="text-sm">
      Untuk item di luar menu, misalnya sewa kartu atau titipan. Masuk pendapatan lain-lain dan tercatat di log.
    </p>
    <KitField label="Nama item">
      <input
        v-model="name"
        class="field w-full"
      >
    </KitField>
    <div class="grid grid-cols-2 gap-3">
      <KitField label="Harga">
        <KitMoney
          v-model="price"
          label="Harga"
        />
      </KitField>
      <KitField label="Jumlah">
        <input
          :value="qty"
          class="field num w-full"
          inputmode="numeric"
          @input="qty = Number(($event.target as HTMLInputElement).value.replace(/\D/g, '')) || 1"
        >
      </KitField>
    </div>
    <button
      type="button"
      class="btn btn-main w-full"
      :disabled="name.length < 2 || Number(price) < 1"
      @click="save"
    >
      Tambah ke tagihan
    </button>
  </div>
</template>
