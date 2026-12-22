import type { RouterConfig } from '@nuxt/schema'
import { createWebHistory, type RouterHistory } from 'vue-router'
import { onAdminSite } from '~/utils/site'

/**
 * Di subdomain admin alamat kasir tampil tanpa "/pos": admin.domain/meja, bukan admin.domain/pos/meja.
 * Rute di dalam aplikasi tetap /pos/..., jadi semua tautan dan pengecekan kode tidak perlu diubah.
 * Yang diterjemahkan hanya alamat di bilah browser (riwayat). Alamat lama yang masih memakai /pos tetap bisa dibuka.
 */
const toInternal = (url: string): string =>
  url === '/pos' || url.startsWith('/pos/') || url.startsWith('/pos?') || url.startsWith('/pos#')
    ? url
    : `/pos${url === '/' || /^\/[?#]/.test(url) ? url.slice(1) : url}`

const toExternal = (url: string): string =>
  url === '/pos' || url.startsWith('/pos/') || url.startsWith('/pos?') || url.startsWith('/pos#')
    ? (url.slice(4) || '/').replace(/^([?#])/, '/$1')
    : url

function adminHistory(base: string | undefined): RouterHistory {
  // Nuxt membaca alamat awal langsung dari window.location. Alamat dipasang dulu dalam bentuk /pos/...,
  // lalu kembali tampil tanpa /pos begitu navigasi pertama selesai (lewat replace di bawah).
  const { pathname, search, hash } = window.location
  const start = toInternal(pathname + search + hash)
  if (start !== pathname + search + hash) {
    window.history.replaceState(window.history.state, '', start)
  }
  const inner = createWebHistory(base)
  return {
    get base() { return inner.base },
    get location() { return toInternal(inner.location) },
    get state() { return inner.state },
    push: (to, data) => inner.push(toExternal(to), data),
    replace: (to, data) => inner.replace(toExternal(to), data),
    go: (delta, triggerListeners) => inner.go(delta, triggerListeners),
    listen: cb => inner.listen((to, from, info) => cb(toInternal(to), toInternal(from), info)),
    // href tetap memakai /pos: NuxtLink memakai href sebagai tujuan saat diklik, dan tanpa /pos dianggap
    // halaman pemain lalu dilempar ke beranda. Alamat di bilah browser tetap tanpa /pos (push/replace).
    createHref: location => inner.createHref(location),
    destroy: () => inner.destroy(),
  }
}

export default {
  history: base => (import.meta.client && onAdminSite() ? adminHistory(base) : null),
} satisfies RouterConfig
