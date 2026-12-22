<script setup lang="ts">
import { LESSONS, LEVELS, lessonBySlug } from '~/data/lessons'

definePageMeta({ layout: 'player' })

const route = useRoute()
const { done, mark } = useLessons()
const lesson = computed(() => lessonBySlug(String(route.params.slug)))
const at = computed(() => (lesson.value ? LESSONS.indexOf(lesson.value) : -1))
const prev = computed(() => LESSONS[at.value - 1])
const next = computed(() => (at.value >= 0 ? LESSONS[at.value + 1] : undefined))
const level = computed(() => LEVELS.find(l => l.no === lesson.value?.level))
useHead({ title: () => lesson.value?.title ?? 'Belajar mahjong' })
</script>

<template>
  <div class="pt-5">
    <NuxtLink
      to="/belajar"
      class="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--tema)]"
    >
      <UIcon
        name="i-lucide-arrow-left"
        class="size-4"
      /> Semua pelajaran
    </NuxtLink>

    <p
      v-if="!lesson"
      class="panel mt-4 p-5"
    >
      Pelajaran ini tidak ada. Mungkin tautannya sudah berubah.
    </p>

    <article
      v-else
      :key="lesson.slug"
    >
      <p class="mt-2 text-sm text-tile/75">
        {{ level?.title }}, pelajaran {{ at + 1 }} dari {{ LESSONS.length }}, sekitar {{ lesson.min }} menit
      </p>
      <h1 class="font-display text-4xl font-extrabold leading-tight">
        {{ lesson.title }}
      </h1>
      <p class="mt-1 text-tile/80">
        {{ lesson.sub }}
      </p>

      <section class="mt-5 rounded-2xl bg-[var(--tema-soft)] p-4">
        <h2 class="font-bold">
          Setelah ini kamu bisa
        </h2>
        <ul class="mt-2 space-y-1.5">
          <li
            v-for="g in lesson.goals"
            :key="g"
            class="flex gap-2"
          >
            <UIcon
              name="i-lucide-check"
              class="mt-1 size-4 shrink-0 text-[var(--tema)]"
            /> {{ g }}
          </li>
        </ul>
      </section>

      <div class="mt-6 space-y-4 leading-relaxed">
        <LessonBlock
          v-for="(b, i) in lesson.body"
          :key="i"
          :b="b"
        />
      </div>

      <LessonQuiz
        class="mt-9"
        :items="lesson.quiz"
      />

      <section
        v-if="lesson.faq.length"
        class="mt-9"
      >
        <h2 class="font-display text-2xl font-extrabold">
          Yang sering ditanyakan
        </h2>
        <div class="panel mt-3 divide-y divide-[var(--tema-line)]">
          <details
            v-for="[t, a] in lesson.faq"
            :key="t"
            class="group p-4"
          >
            <summary class="flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
              {{ t }}
              <UIcon
                name="i-lucide-chevron-down"
                class="size-5 shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <p class="mt-2">
              {{ a }}
            </p>
          </details>
        </div>
      </section>

      <button
        type="button"
        class="btn mt-8 flex min-h-12 w-full items-center justify-center gap-2"
        :class="done(lesson.slug) ? 'btn-soft' : 'btn-main'"
        :aria-pressed="done(lesson.slug)"
        @click="mark(lesson.slug, !done(lesson.slug))"
      >
        <UIcon
          :name="done(lesson.slug) ? 'i-lucide-check' : 'i-lucide-book-check'"
          class="size-5"
        />
        {{ done(lesson.slug) ? 'Sudah dibaca' : 'Tandai sudah dibaca' }}
      </button>

      <nav
        class="mt-4 grid grid-cols-2 gap-3"
        aria-label="Pelajaran lain"
      >
        <NuxtLink
          v-if="prev"
          :to="`/belajar/${prev.slug}`"
          class="panel p-4"
        >
          <span class="block text-xs text-tile/75">Sebelumnya</span>
          <b>{{ prev.title }}</b>
        </NuxtLink>
        <NuxtLink
          v-if="next"
          :to="`/belajar/${next.slug}`"
          class="panel col-start-2 p-4 text-right"
        >
          <span class="block text-xs text-tile/75">Berikutnya</span>
          <b>{{ next.title }}</b>
        </NuxtLink>
      </nav>
    </article>
  </div>
</template>
