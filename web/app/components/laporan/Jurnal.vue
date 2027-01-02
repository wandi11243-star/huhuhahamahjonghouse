<script setup lang="ts">
import { REF } from '~/utils/finance'
import { jam, rupiah, tanggal } from '~/utils/format'

/**
 * Daftar catatan keuangan per halaman. Yang diketik sendiri bisa dihapus dan dipulihkan; yang otomatis tidak.
 * `own` = tampilan ringkas untuk Catat biaya, hanya catatan yang diketik sendiri.
 */
interface JournalRow { id: number, business_day: string, occurred_at: string, memo: string | null, ref_type: string, ref_id: string | number | null, staff_name: string | null, own: boolean, lines: { id?: number, account: string, name: string, debit: number, credit: number }[] }
type Deleted = Omit<JournalRow, 'own' | 'ref_id'> & { journal_id: number, reason: string, deleted_name: string | null, deleted_at: string }

const props = withDefaults(defineProps<{ from?: string, to?: string, own?: boolean }>(), { from: '', to: '', own: false })
const { post } = useApi()
const trash = ref(false)
const path = computed(() => (trash.value ? '/pos/finance/deleted' : `/pos/finance/journals?from=${props.from}&to=${props.to}${props.own ? '&type=sendiri' : ''}`))
const { rows, meta, page, filters, error, loading, reload } = useList<JournalRow | Deleted>(path, props.own ? { q: '' } : { type: '', q: '' })
const remove = ref<JournalRow | null>(null)
const busy = ref(0)
const err = ref('')

const isDeleted = (j: JournalRow | Deleted): j is Deleted => 'journal_id' in j
const amount = (j: { lines: { debit: number }[] }): number => j.lines.reduce((a, l) => a + l.debit, 0)
const number = (j: JournalRow | Deleted): number => (isDeleted(j) ? j.journal_id : j.id)

const run = async (reason: string): Promise<void> => {
  await post(`/pos/finance/journals/${remove.value?.id}/delete`, { reason })
  await reload()
}
async function restore(j: Deleted): Promise<void> {
  busy.value = j.id
  err.value = ''
  try {
    await post(`/pos/finance/deleted/${j.id}/restore`)
    await reload()
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = 0
  }
}
function showTrash(v: boolean): void {
  rows.value = null
  trash.value = v
}
defineExpose({ reload })
</script>

<template>
  <div>
    <div class="mb-3 flex flex-wrap items-center gap-2 print:hidden">
      <template v-if="!trash">
        <select
          v-if="!own"
          v-model="filters.type"
          aria-label="Saring jenis"
          class="field !w-auto"
        >
          <option value="">
            Semua jenis
          </option>
          <option value="sendiri">
            Yang diketik sendiri
          </option>
          <option
            v-for="(t, k) in REF"
            :key="k"
            :value="k"
          >
            {{ t }}
          </option>
        </select>
        <input
          v-model="filters.q"
          type="search"
          class="field min-w-0 flex-1 basis-40"
          aria-label="Cari catatan"
          placeholder="Cari catatan"
        >
        <slot />
      </template>
      <p
        v-else
        class="min-w-0 flex-1 font-semibold"
      >
        Catatan yang dihapus. Tidak dihitung di laporan.
      </p>
      <button
        type="button"
        class="btn btn-soft"
        @click="showTrash(!trash)"
      >
        <UIcon
          :name="trash ? 'i-lucide-arrow-left' : 'i-lucide-trash-2'"
          class="size-4 shrink-0"
        /> {{ trash ? 'Kembali' : 'Yang dihapus' }}
      </button>
    </div>
    <KitErr :msg="error || err" />
    <KitSkel
      v-if="!rows && !error"
      :count="6"
    />
    <KitEmpty v-if="rows && !rows.length">
      {{ trash ? 'Tidak ada catatan yang dihapus.' : filters.q || filters.type ? 'Tidak ada catatan yang cocok.' : 'Belum ada catatan di rentang ini.' }}
    </KitEmpty>
    <ul
      v-if="rows?.length"
      class="space-y-2"
      :class="loading ? 'opacity-60' : ''"
    >
      <li
        v-for="j in rows"
        :key="j.id"
        class="rounded-xl border-l-4 bg-white p-3 text-sm"
        :class="trash ? 'border-red-dot' : 'border-blue-dot'"
      >
        <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
          <div class="min-w-0 flex-1 basis-52">
            <b class="text-base">{{ own ? '' : `#${number(j)} ` }}{{ REF[j.ref_type] ?? j.ref_type }}{{ !isDeleted(j) && j.ref_id ? ` ${j.ref_id}` : '' }}</b>
            <p
              v-if="j.memo"
              class="break-words"
            >
              {{ j.memo }}
            </p>
            <p class="text-ink/70">
              {{ tanggal(j.business_day) }}, {{ jam(j.occurred_at) }}{{ j.staff_name ? `, ${j.staff_name}` : '' }}
            </p>
          </div>
          <b class="num text-base">{{ rupiah(amount(j)) }}</b>
          <button
            v-if="isDeleted(j)"
            type="button"
            class="btn btn-sm btn-main print:hidden"
            :disabled="busy === j.id"
            @click="restore(j)"
          >
            {{ busy === j.id ? 'Memproses…' : 'Pulihkan' }}
          </button>
          <button
            v-else-if="j.own"
            type="button"
            class="btn btn-sm btn-danger print:hidden"
            @click="remove = j"
          >
            Hapus
          </button>
        </div>
        <p
          v-if="isDeleted(j)"
          class="mt-1 text-red-dot"
        >
          Dihapus{{ j.deleted_name ? ` oleh ${j.deleted_name}` : '' }}, {{ tanggal(j.deleted_at) }} {{ jam(j.deleted_at) }}: {{ j.reason }}
        </p>
        <table
          v-if="!own"
          class="mt-1 w-full"
        >
          <thead class="sr-only">
            <tr>
              <th scope="col">
                Akun
              </th>
              <th scope="col">
                Debit
              </th>
              <th scope="col">
                Kredit
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(l, i) in j.lines"
              :key="i"
            >
              <td :class="l.credit ? 'pl-4 sm:pl-6' : ''">
                {{ l.account }} {{ l.name }}
              </td>
              <td class="num w-24 text-right align-top sm:w-32">
                {{ l.debit ? rupiah(l.debit) : '' }}
              </td>
              <td class="num w-24 text-right align-top sm:w-32">
                {{ l.credit ? rupiah(l.credit) : '' }}
              </td>
            </tr>
          </tbody>
        </table>
      </li>
    </ul>
    <KitPager
      v-model="page"
      :meta="meta"
      :busy="loading"
      unit="catatan"
    />
    <p
      v-if="!trash && !own"
      class="mt-3 text-sm text-ink/70 print:hidden"
    >
      Catatan tanpa tombol Hapus dibuat otomatis. Penjualan dibatalkan dari tagihannya, belanja dari Menu & stok.
    </p>
    <KitReason
      v-if="remove"
      :title="`Hapus ${REF[remove.ref_type] ?? 'catatan'} ${rupiah(amount(remove))}?`"
      text="Untung rugi, kas, dan neraca langsung menyesuaikan. Catatannya masih bisa dipulihkan dari Yang dihapus."
      :options="['Salah input', 'Tercatat dua kali', 'Transaksi batal']"
      :run="run"
      @close="remove = null"
    />
  </div>
</template>
