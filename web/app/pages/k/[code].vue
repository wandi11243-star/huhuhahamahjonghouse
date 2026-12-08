<script setup lang="ts">
import type { Card } from '~/components/PlayerCard.vue'

definePageMeta({ layout: 'player' })

interface Tag extends Partial<Card> { linked: boolean, member_id?: number, nickname?: string }

const route = useRoute()
const code = String(route.params.code)
const { get, post } = useApi()
const { member, memberLoaded, loadMember } = useSession()
const tag = ref<Tag | null>(null)
const pin = ref('')
const err = ref('')

onMounted(async () => {
  try {
    tag.value = await get<Tag>(`/public/tag/${encodeURIComponent(code)}`)
    if (!memberLoaded.value) {
      await loadMember()
    }
    if (tag.value.linked && member.value?.id === tag.value.member_id) {
      await navigateTo('/', { replace: true })
    }
  }
  catch (e) {
    err.value = (e as Error).message
  }
})

async function enter(): Promise<void> {
  err.value = ''
  try {
    await post('/member/login-tag', { code, pin: pin.value })
    await loadMember()
    await navigateTo('/', { replace: true })
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
</script>

<template>
  <div class="pt-8">
    <h1 class="mb-4 font-display text-3xl font-extrabold">
      Huhu Haha
    </h1>
    <p
      v-if="err"
      role="alert"
      class="mb-3 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <div
      v-if="tag && !tag.linked"
      class="tile p-5"
    >
      <h2 class="text-2xl font-bold">
        Gantungan belum terhubung
      </h2>
      <p class="mt-1">
        Minta kasir menghubungkan gantungan ini ke akun member kamu.
      </p>
    </div>
    <template v-else-if="tag">
      <form
        class="tile mt-5 space-y-2 p-4"
        @submit.prevent="enter"
      >
        <p class="font-bold">
          Ini gantungan kamu, {{ tag.nickname }}?
        </p>
        <label class="block space-y-1 text-sm font-semibold"><span>PIN</span>
          <UInput
            v-model="pin"
            type="password"
            inputmode="numeric"
            maxlength="6"
            class="w-full"
            required
          />
        </label>
        <UButton
          type="submit"
          block
          size="lg"
        >
          Masuk sebagai {{ tag.nickname }}
        </UButton>
      </form>
      <div
        v-if="tag.life"
        class="mt-6"
      >
        <PlayerCard :card="(tag as Card)" />
      </div>
    </template>
  </div>
</template>
