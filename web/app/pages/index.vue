<script setup lang="ts">
definePageMeta({ layout: 'player' })

const { member, memberLoaded, loadMember } = useSession()
onMounted(() => {
  if (!memberLoaded.value) {
    void loadMember()
  }
})
</script>

<template>
  <div>
    <template v-if="memberLoaded">
      <MemberHome v-if="member" />
      <GuestHome v-else />
    </template>
  </div>
</template>
