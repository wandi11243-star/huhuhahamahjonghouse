<script setup lang="ts">
import { durasi, rupiah } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

interface Reward { id?: number, name: string, points: number | string, kind: 'potongan' | 'produk' | 'jam', value: number | '', product_id: number | string, minutes?: number | string, product_price?: number }
interface Summary {
  tiers: Record<string, number>
  points: { outstanding: number, earned: number, redeemed: number }
  by_source: { kind: string, points: number }[]
  top_rewards: { name: string, n: number }[]
  vouchers: { n: number, value: number }
  hours: { minutes: number }
}
interface Product { id: number, name: string, price: number, partner_id: number | null }

const SRC: Record<string, string> = { belanja: 'Belanja', datang: 'Datang ke venue', jam: 'Jam main', game: 'Game selesai', bonus: 'Bonus paket', koreksi: 'Koreksi staf', tukar: 'Ditukar', batal: 'Batal tagihan' }

const { post } = useApi()
const { data: sum } = usePoll<Summary>('/pos/loyalty/summary', 0)
const { data: rewards, reload } = usePoll<Reward[]>('/pos/rewards', 0)
const { data: menu } = usePoll<{ products: Product[] }>('/pos/products', 0)
const { data: s, reload: reloadSettings } = usePoll<Record<string, number>>('/pos/settings', 0)
const edit = ref<Reward | null>(null)
const err = ref('')

const valueOf = (r: Reward) => (r.kind === 'potongan' ? Number(r.value) : r.kind === 'jam' ? Math.round((Number(r.minutes) || 0) / 60 * 50000) : r.product_price || 0)
const back = (r: Reward) => (Number(r.points) && s.value?.points_per_rp ? (valueOf(r) / (Number(r.points) * s.value.points_per_rp) * 100).toFixed(1) : '-')
const ownProducts = computed(() => (menu.value?.products ?? []).filter(p => !p.partner_id))

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
    edit.value = null
    await reload()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
function body(r: Reward, active = true): Record<string, unknown> {
  return { id: r.id, name: r.name, points: Number(r.points), kind: r.kind, active, value: r.kind === 'potongan' ? Number(r.value) : undefined, product_id: r.kind === 'produk' ? Number(r.product_id) || undefined : undefined, minutes: r.kind === 'jam' ? Number(r.minutes) || undefined : undefined }
}
const save = () => act(() => post('/pos/rewards', body(edit.value!)))
const remove = () => act(() => post('/pos/rewards', body(edit.value!, false)))
const digits = (v: string) => v.replace(/\D/g, '')
</script>

<template>
  <div>
    <KitTitle v-if="!s || !sum">
      Poin, hadiah & voucher
    </KitTitle>
    <template v-else>
      <KitTitle sub="Deposit, poin belanja, dan tier member. Terpisah dari skor permainan.">
        Poin, hadiah & voucher
      </KitTitle>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div
          v-for="[k, v] in [['Member', sum.tiers.member], ['Silver', sum.tiers.silver], ['Gold', sum.tiers.gold]]"
          :key="k"
          class="bg-white rounded-2xl p-4"
        >
          <p class="text-sm">
            Tier {{ k }}
          </p>
          <p class="font-display text-2xl font-extrabold num">
            {{ v ?? 0 }}
          </p>
        </div>
        <div class="bg-white rounded-2xl p-4">
          <p class="text-sm">
            Poin beredar
          </p>
          <p class="font-display text-2xl font-extrabold num">
            {{ sum.points.outstanding }}
          </p>
          <p class="text-xs">
            Diberikan {{ sum.points.earned }}, ditukar {{ sum.points.redeemed }}
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 mb-4">
        <KitPanel title="Hadiah tukar poin">
          <template #right>
            <button
              class="btn btn-main py-1.5"
              @click="edit = { name: '', points: '', kind: 'produk', value: '', product_id: '' }"
            >
              <UIcon
                name="i-lucide-plus"
                class="size-4"
              /> Tambah
            </button>
          </template>
          <ul class="text-sm">
            <li
              v-for="r in rewards"
              :key="r.id"
              class="flex items-center justify-between gap-3 py-2 border-t border-pos first:border-0"
            >
              <span class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-gift"
                  class="size-4 text-red-dot shrink-0"
                />
                <span><b>{{ r.name }}</b><span class="block text-xs">{{ r.points }} poin, nilai {{ rupiah(valueOf(r)) }}, kembali ke tamu {{ back(r) }}% dari belanja</span></span>
              </span>
              <button
                class="btn btn-xs btn-line"
                @click="edit = { ...r, product_id: r.product_id || '', value: r.value || '' }"
              >
                Ubah
              </button>
            </li>
          </ul>
          <p class="text-xs mt-3">
            Persen kembali dihitung dari aturan {{ rupiah(s.points_per_rp) }} = 1 poin. Di atas 10% mulai menggerus margin minuman.
          </p>
        </KitPanel>
        <div class="space-y-4">
          <KitPanel title="Asal poin">
            <KitRow
              v-for="r in sum.by_source"
              :key="r.kind"
              :k="SRC[r.kind] || r.kind"
              :v="`${r.points > 0 ? '+' : ''}${r.points}`"
            />
            <p class="text-xs mt-2">
              Tidak ada poin dari menang atau skor. Ini sengaja, supaya peringkat tidak berubah jadi taruhan terselubung.
            </p>
          </KitPanel>
          <KitPanel title="Paling sering ditukar">
            <KitRow
              v-for="r in sum.top_rewards"
              :key="r.name"
              :k="r.name"
              :v="`${r.n} kali`"
            />
            <p
              v-if="!sum.top_rewards.length"
              class="text-sm"
            >
              Belum ada penukaran.
            </p>
            <KitRow
              k="Voucher aktif"
              :v="`${sum.vouchers.n}, ${rupiah(sum.vouchers.value)}`"
            />
            <KitRow
              k="Jam main prabayar beredar"
              :v="durasi(sum.hours.minutes)"
            />
          </KitPanel>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <PosSettingsForm
          title="Aturan deposit"
          icon="i-lucide-piggy-bank"
          tone="green"
          :s="s"
          :fields="[['deposit_min_topup', 'Minimal isi', 'rp'], ['deposit_max', 'Saldo maksimal', 'rp', 'Batasi supaya uang titipan tamu tidak menumpuk.'], ['deposit_bonus_from', 'Bonus mulai dari', 'rp'], ['deposit_bonus_pct', 'Bonus', { unit: '%' }]]"
          note="Bonus dicatat sebagai biaya promosi saat isi deposit. Deposit tidak bisa dipindah antar member dan hanya untuk membayar di sini."
          @saved="reloadSettings"
        />
        <PosSettingsForm
          title="Aturan poin"
          icon="i-lucide-star"
          tone="gold"
          :s="s"
          :fields="[['points_per_rp', 'Belanja per 1 poin', 'rp'], ['points_visit', 'Poin tiap datang main', 'num', 'Sekali per hari usaha'], ['points_per_hour', 'Poin tiap jam main'], ['points_per_game', 'Poin tiap game selesai', 'num', 'Sama untuk menang atau kalah'], ['points_on_partner', 'Makanan tetangga juga dapat poin', 'switch', 'Biasanya mati, karena untung kita dari makanan tetangga hanya komisi.']]"
          note="Poin dari belanja dan kehadiran, tidak pernah dari skor atau kemenangan. Poin tidak bisa ditukar uang."
          @saved="reloadSettings"
        />
        <PosSettingsForm
          title="Aturan tier"
          icon="i-lucide-crown"
          tone="blue"
          :s="s"
          :fields="[['tier_window_days', 'Dihitung dari belanja berapa hari terakhir'], ['tier_silver_spend', 'Belanja untuk Silver', 'rp'], ['tier_silver_disc', 'Diskon Silver', { unit: '%' }], ['tier_gold_spend', 'Belanja untuk Gold', 'rp'], ['tier_gold_disc', 'Diskon Gold', { unit: '%' }]]"
          note="Diskon tier berlaku untuk sewa meja dan minuman kita, otomatis di tagihan bila member dipasang."
          @saved="reloadSettings"
        />
      </div>
    </template>

    <KitModal
      v-if="edit"
      :title="edit.id ? 'Ubah hadiah' : 'Tambah hadiah'"
      @close="edit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <KitField label="Nama hadiah">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField label="Poin yang dibutuhkan">
          <input
            :value="edit.points"
            class="field num"
            inputmode="numeric"
            @input="edit.points = digits(($event.target as HTMLInputElement).value)"
          >
        </KitField>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="[k, t] in ([['produk', 'Menu gratis'], ['potongan', 'Potongan tagihan'], ['jam', 'Jam main']] as const)"
            :key="k"
            class="btn"
            :class="edit.kind === k ? 'btn-main' : 'btn-soft'"
            @click="edit.kind = k"
          >
            {{ t }}
          </button>
        </div>
        <KitField
          v-if="edit.kind === 'produk'"
          label="Minuman"
        >
          <select
            v-model="edit.product_id"
            class="field"
          >
            <option value="">
              Pilih
            </option>
            <option
              v-for="p in ownProducts"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }} ({{ rupiah(p.price) }})
            </option>
          </select>
        </KitField>
        <KitField
          v-else-if="edit.kind === 'jam'"
          label="Menit jam main"
        >
          <input
            :value="edit.minutes || ''"
            class="field num"
            inputmode="numeric"
            @input="edit.minutes = digits(($event.target as HTMLInputElement).value)"
          >
        </KitField>
        <KitField
          v-else
          label="Nilai potongan"
        >
          <KitMoney
            v-model="edit.value"
            label="Nilai potongan"
          />
        </KitField>
        <p class="text-xs">
          Hadiah berupa uang tunai, saldo, atau deposit ditolak sistem.
        </p>
        <button
          class="btn btn-main w-full"
          @click="save"
        >
          Simpan
        </button>
        <button
          v-if="edit.id"
          class="btn btn-soft w-full"
          @click="remove"
        >
          Hapus hadiah
        </button>
      </div>
    </KitModal>
  </div>
</template>
