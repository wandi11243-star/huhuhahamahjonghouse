<script setup lang="ts">
import type { Approval } from '~/composables/useSupervisor'

interface StaffRow { id: number, name: string, role: string, supervisor: boolean | number, active: boolean | number }

defineProps<{ message: string }>()
const emit = defineEmits<{ ok: [approval: Approval], cancel: [] }>()

const { get } = useApi()
const sups = ref<StaffRow[]>([])
const staffId = ref<number | ''>('')
const pin = ref('')

onMounted(async () => {
  try {
    sups.value = (await get<StaffRow[]>('/pos/staff')).filter(s => s.active && (s.role === 'owner' || s.supervisor))
  }
  catch {
    sups.value = []
  }
})
const submit = (): void => emit('ok', { staff_id: Number(staffId.value), pin: pin.value })
</script>

<template>
  <Teleport to="body">
    <AppSheet
      title="Perlu persetujuan"
      @close="emit('cancel')"
    >
      <p class="mb-3 text-sm">
        {{ message }}
      </p>
      <select
        v-model="staffId"
        aria-label="Supervisor"
        class="mb-3 w-full rounded-lg border border-pos px-3 py-2"
      >
        <option value="">
          Pilih supervisor
        </option>
        <option
          v-for="s in sups"
          :key="s.id"
          :value="s.id"
        >
          {{ s.name }}
        </option>
      </select>
      <input
        v-model="pin"
        type="password"
        inputmode="numeric"
        maxlength="6"
        aria-label="PIN supervisor"
        placeholder="PIN supervisor"
        class="num w-full rounded-lg border border-pos px-3 py-2 tracking-widest"
        @keyup.enter="staffId && pin.length >= 4 && submit()"
      >
      <template #footer>
        <UButton
          block
          :disabled="!staffId || pin.length < 4"
          @click="submit"
        >
          Setujui
        </UButton>
      </template>
    </AppSheet>
  </Teleport>
</template>
