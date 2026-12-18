<script setup lang="ts">
import type { GameView, HandInput } from '~/types/game'
import { ruleDef } from '~/utils/mahjong'

// Sheet kecil: kong, penalti, skor manual, kursi tamu, dan setelan dealer.
const props = defineProps<{ kind: 'kong' | 'penalty' | 'manual' | 'guest' | 'setup', game: GameView | null, seat?: number, rules?: { key: string, name: string, short: string }[] }>()
const emit = defineEmits<{ close: [], hand: [input: HandInput], guest: [seat: number, name: string], setup: [dealer: number, rule: string] }>()

const err = ref('')
const note = ref('Salah hu')
const penaltySeat = ref<number | null>(null)
const manual = ref(['', '', '', ''])
const name = ref('')
const dealer = ref(props.game?.first_dealer ?? 0)
const rule = ref(props.game?.ruleset ?? 'orama108')
const sum = computed(() => manual.value.reduce((a, x) => a + (Number(x) || 0), 0))
const seatName = computed(() => props.game?.seats.find(s => s.seat === props.seat)?.name)
/** Nilai kong dan penalti ikut aturan game (aturan buatan bisa mengubahnya). */
const def = computed(() => ruleDef(props.game?.rule.def ?? props.game?.ruleset))
/** Cara bayar saldo: kong dan penalti dibayar oleh lawan. */
const saldo = computed(() => def.value.pay === 'saldo')
const kongValue = (k: 'terbuka' | 'tertutup'): string => {
  const v = def.value.kong?.[k] ?? 0
  return saldo.value ? `+${v * 3} (tiap lawan −${v})` : `+${v}`
}
const NOTES = ['Salah hu', 'Salah chi, pong, atau kong', 'Membuka dinding', 'Pelanggaran sedang']

function fail(e: unknown): void {
  err.value = (e as Error).message
}
const kong = (k: 'terbuka' | 'tertutup'): void => emit('hand', { kind: 'kong', seat: props.seat, kong: k })
defineExpose({ fail })
</script>

<template>
  <AppSheet
    v-if="kind === 'kong'"
    :title="`Kong ${seatName}`"
    :sub="saldo ? 'Tiap lawan langsung bayar, siapa pun yang menang nanti.' : 'Langsung dapat poin, siapa pun yang menang nanti.'"
    @close="emit('close')"
  >
    <p
      v-if="err"
      role="alert"
      class="mb-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <div class="grid gap-2">
      <button
        class="flex items-center justify-between rounded-2xl border-2 border-pos p-4 text-left"
        @click="kong('terbuka')"
      >
        <span><b>Kong terbuka</b><span class="block text-sm text-ink/70">Dari buangan, atau pong jadi kong</span></span><b class="num text-xl">{{ kongValue('terbuka') }}</b>
      </button>
      <button
        class="flex items-center justify-between rounded-2xl border-2 border-pos p-4 text-left"
        @click="kong('tertutup')"
      >
        <span><b>Kong tertutup</b><span class="block text-sm text-ink/70">Empat ubin dari tangan sendiri</span></span><b class="num text-xl">{{ kongValue('tertutup') }}</b>
      </button>
    </div>
  </AppSheet>

  <AppSheet
    v-else-if="kind === 'penalty' && game"
    title="Catat penalti"
    :sub="saldo ? `Pelanggar −${def.penalty * 3}, setiap pemain lain +${def.penalty}. Pelanggar tidak boleh menang di hand ini.` : `Pelanggar 0, setiap pemain lain +${def.penalty}. Pelanggar tidak boleh menang di hand ini.`"
    @close="emit('close')"
  >
    <p
      v-if="err"
      role="alert"
      class="mb-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <SeatPick
      :seats="game.seats"
      :value="penaltySeat"
      @pick="s => penaltySeat = s"
    />
    <div class="mt-3 flex flex-wrap gap-1.5">
      <button
        v-for="n in NOTES"
        :key="n"
        class="rounded-full px-3 py-1.5 text-sm"
        :class="note === n ? 'bg-ink text-tile' : 'bg-pos'"
        @click="note = n"
      >
        {{ n }}
      </button>
    </div>
    <template #footer>
      <UButton
        block
        size="lg"
        :disabled="penaltySeat === null"
        @click="emit('hand', { kind: 'penalti', seat: penaltySeat, note })"
      >
        Simpan penalti
      </UButton>
    </template>
  </AppSheet>

  <AppSheet
    v-else-if="kind === 'manual' && game"
    title="Skor ronde"
    sub="Isi skor tiap pemain. Totalnya harus nol."
    @close="emit('close')"
  >
    <p
      v-if="err"
      role="alert"
      class="mb-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <div class="space-y-2">
      <label
        v-for="(s, i) in game.seats"
        :key="s.seat"
        class="flex items-center gap-3"
      ><span class="flex-1 font-semibold">{{ s.name }}</span>
        <UInput
          v-model="manual[i]"
          inputmode="numeric"
          class="w-32 text-right"
          :aria-label="`Skor ${s.name}`"
        />
      </label>
    </div>
    <p
      class="mt-3 font-bold"
      :class="sum ? 'text-red-dot' : 'text-jade'"
    >
      Total {{ sum }}
    </p>
    <template #footer>
      <UButton
        block
        size="lg"
        :disabled="sum !== 0 || manual.every(x => !x)"
        @click="emit('hand', { kind: 'manual', scores: manual.map(x => Number(x) || 0) })"
      >
        Simpan ronde
      </UButton>
    </template>
  </AppSheet>

  <AppSheet
    v-else-if="kind === 'guest'"
    title="Isi kursi dengan tamu"
    sub="Tamu tidak punya akun. Skornya tercatat di meja ini saja."
    @close="emit('close')"
  >
    <p
      v-if="err"
      role="alert"
      class="mb-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <UInput
      v-model="name"
      placeholder="Nama tamu"
      maxlength="20"
      class="w-full"
      aria-label="Nama tamu"
      autofocus
    />
    <template #footer>
      <UButton
        block
        size="lg"
        :disabled="name.trim().length < 2"
        @click="emit('guest', seat ?? 0, name.trim())"
      >
        Simpan
      </UButton>
    </template>
  </AppSheet>

  <AppSheet
    v-else-if="kind === 'setup' && game"
    title="Dealer pertama dan aturan"
    sub="Hanya bisa diubah sebelum hand pertama."
    @close="emit('close')"
  >
    <p
      v-if="err"
      role="alert"
      class="mb-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <h3 class="mb-2 font-bold">
      Dealer pertama
    </h3>
    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="s in game.seats"
        :key="s.seat"
        :disabled="s.empty"
        class="rounded-2xl border-2 p-3 text-left disabled:opacity-35"
        :class="dealer === s.seat ? 'border-felt bg-felt/10' : 'border-pos'"
        @click="dealer = s.seat"
      >
        <b>{{ s.name }}</b><span class="block text-xs">Kursi {{ s.seat + 1 }}</span>
      </button>
    </div>
    <h3 class="mb-2 mt-4 font-bold">
      Aturan
    </h3>
    <div class="grid gap-2">
      <button
        v-for="r in rules ?? []"
        :key="r.key"
        class="rounded-2xl border-2 p-3 text-left"
        :class="rule === r.key ? 'border-felt bg-felt/10' : 'border-pos'"
        @click="rule = r.key"
      >
        <b>{{ r.name }}</b><span class="block text-xs">{{ r.short }}</span>
      </button>
    </div>
    <template #footer>
      <UButton
        block
        size="lg"
        @click="emit('setup', dealer, rule)"
      >
        Simpan
      </UButton>
    </template>
  </AppSheet>
</template>
