<script setup lang="ts">
/**
 * Aturan main: setelan aturan untuk yang boleh mengelola, dan panduan untuk semua staf
 * supaya bisa menjelaskan ke pemain tanpa keluar dari kasir.
 */
definePageMeta({ layout: 'pos', middleware: 'staff' })

const route = useRoute()
const { can } = useAccess()
const manage = computed(() => can('aturan', 2))
const tab = ref<'setelan' | 'panduan'>(route.query.tab === 'panduan' || !manage.value ? 'panduan' : 'setelan')
watch(manage, (m) => {
  if (!m) {
    tab.value = 'panduan'
  }
})

const { data: s, reload: reloadSettings } = usePoll<Record<string, string>>(() => (manage.value ? '/pos/settings' : ''), 0)
const { all: allRules, reload: reloadRules } = useRules()
const RULES = computed(() => allRules.value.map(r => [r.key, r.name] as const))
</script>

<template>
  <div>
    <template v-if="manage">
      <KitTitle sub="Aturan yang dipakai di meja, kalkulator pemain, dan papan TV.">
        Aturan main
      </KitTitle>
      <KitTabs
        v-model="tab"
        class="mb-4"
        :items="[['setelan', 'Setelan'], ['panduan', 'Panduan']]"
      />
    </template>
    <div
      v-if="manage && tab === 'setelan'"
      class="space-y-4"
    >
      <KitSkel v-if="!s" />
      <template v-else>
        <PosSettingsForm
          title="Aturan utama"
          icon="i-lucide-dices"
          tone="blue"
          :s="s"
          :fields="[
            ['game_ruleset', 'Aturan utama', { options: RULES }],
            ['big_hand_faan', 'Skor besar dicek staf mulai', { unit: 'poin' }, 'Kemenangan sebesar ini baru dihitung setelah disetujui staf.'],
            ['min_games_season', 'Minimal main untuk jadi juara musim', { unit: 'game' }],
            ['beginner_max', 'Masih disebut pemula sampai', { unit: 'game' }],
          ]"
          note="Skor hanya untuk peringkat. Tidak ada hubungannya dengan uang, deposit, atau poin belanja."
          @saved="reloadSettings(); reloadRules()"
        />
        <PosRuleSettings
          :value="s.rules_off"
          :main="s.game_ruleset"
          @saved="reloadSettings"
        />
        <PosCustomRules @saved="reloadSettings" />
      </template>
    </div>
    <RuleGuide
      v-else
      pos
    />
  </div>
</template>
