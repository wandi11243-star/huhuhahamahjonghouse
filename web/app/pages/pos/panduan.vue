<script setup lang="ts">
/** Panduan pemakaian, menurut peran yang sedang masuk. Isinya di utils/guide.ts. */
definePageMeta({ layout: 'pos', middleware: 'staff' })

const route = useRoute()
const { staff, staffStatus } = useSession()
const q = ref('')

const topics = computed(() => guideFor(staff.value?.role ?? 'floor', featureList(staffStatus.value?.features_off)))
const found = computed(() => searchGuide(topics.value, q.value))
const groups = computed(() => [...new Set(found.value.map(t => t.group))].map(name => ({ name, items: found.value.filter(t => t.group === name) })))

/** Di HP daftar dan isi bergantian, jadi tanpa pilihan yang tampil daftarnya. Di layar lebar isi pertama langsung terbuka. */
const picked = computed(() => topics.value.find(t => t.id === route.query.topik))
const topic = computed(() => picked.value ?? topics.value[0])
const next = computed(() => topics.value[topics.value.findIndex(t => t.id === topic.value?.id) + 1])

watch(() => route.query.topik, () => window.scrollTo({ top: 0 }))

// Topik yang dibuka dari tombol bantuan bisa berada di bawah daftar.
const list = ref<HTMLElement | null>(null)
onMounted(() => {
  const active = list.value?.querySelector<HTMLElement>('[aria-current]')
  if (list.value && active) {
    list.value.scrollTop = active.offsetTop - list.value.clientHeight / 2
  }
})
</script>

<template>
  <div>
    <KitTitle sub="Langkah singkat untuk tiap pekerjaan di kasir. Tombol tanda tanya di atas layar membuka panduan halaman yang sedang dibuka.">
      Panduan
    </KitTitle>
    <div class="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
      <nav
        ref="list"
        class="bg-white rounded-2xl p-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto scroll-thin"
        :class="picked ? 'hidden lg:block' : ''"
        aria-label="Daftar panduan"
      >
        <input
          v-model="q"
          type="search"
          aria-label="Cari panduan"
          placeholder="Cari, misalnya diskon"
          class="field field-sm w-full"
        >
        <div
          v-for="g in groups"
          :key="g.name"
          class="mt-3"
        >
          <p class="px-3 mb-1 text-xs font-semibold text-ink/70">
            {{ g.name }}
          </p>
          <ul>
            <li
              v-for="t in g.items"
              :key="t.id"
            >
              <NuxtLink
                :to="{ query: { topik: t.id } }"
                class="flex items-center gap-2.5 rounded-xl px-3 py-2.5 lg:py-2 text-sm font-semibold"
                :class="t.id === topic?.id ? 'lg:bg-felt lg:text-tile' : 'hover:bg-pos'"
                :aria-current="t.id === topic?.id ? 'page' : undefined"
              >
                <UIcon
                  :name="t.icon"
                  class="size-[18px] shrink-0"
                /> {{ t.title }}
              </NuxtLink>
            </li>
          </ul>
        </div>
        <p
          v-if="!found.length"
          class="px-3 py-4 text-sm"
        >
          Tidak ada panduan yang cocok dengan "{{ q }}".
        </p>
      </nav>

      <article
        v-if="topic"
        class="bg-white rounded-2xl p-5 md:p-7"
        :class="picked ? '' : 'hidden lg:block'"
      >
        <NuxtLink
          :to="{ query: {} }"
          class="lg:hidden inline-flex items-center gap-1 text-sm font-semibold mb-3"
        >
          <UIcon
            name="i-lucide-chevron-left"
            class="size-4"
          /> Semua panduan
        </NuxtLink>
        <div class="flex flex-wrap items-start justify-between gap-3">
          <h2 class="text-2xl font-extrabold">
            {{ topic.title }}
          </h2>
          <NuxtLink
            v-if="topic.to"
            :to="topic.to"
            class="btn btn-soft py-2 text-sm"
          >
            Buka halamannya
          </NuxtLink>
        </div>
        <p class="mt-1 max-w-[65ch]">
          {{ topic.intro }}
        </p>
        <ol class="mt-5 space-y-4 max-w-[70ch]">
          <li
            v-for="(s, i) in topic.steps"
            :key="i"
            class="flex gap-3"
          >
            <span class="size-7 shrink-0 rounded-full bg-felt text-tile text-sm font-bold grid place-items-center num">{{ i + 1 }}</span>
            <span class="pt-0.5">{{ s }}</span>
          </li>
        </ol>
        <section
          v-if="topic.notes?.length"
          class="mt-6 rounded-xl bg-pos p-4 max-w-[74ch]"
        >
          <h3 class="font-bold mb-2">
            Perlu diingat
          </h3>
          <ul class="space-y-2 list-disc pl-5">
            <li
              v-for="n in topic.notes"
              :key="n"
            >
              {{ n }}
            </li>
          </ul>
        </section>
        <NuxtLink
          v-if="next"
          :to="{ query: { topik: next.id } }"
          class="mt-6 inline-flex items-center gap-1.5 font-semibold underline"
        >
          Berikutnya: {{ next.title }}
        </NuxtLink>
      </article>
    </div>
  </div>
</template>
