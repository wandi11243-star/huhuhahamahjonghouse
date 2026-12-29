// SPA statis (nuxt generate). Saat dev, /api dan /sanctum diteruskan ke Laravel supaya tetap same-origin.
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxt/eslint', '@vite-pwa/nuxt'],
  ssr: false,
  devtools: { enabled: false },

  app: {
    head: {
      htmlAttrs: { lang: 'id' },
      title: 'Huhu Haha Mahjong House',
      meta: [{ name: 'theme-color', content: '#0F6E36' }],
      link: [
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '64x64' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },
  css: ['~/assets/css/main.css'],

  colorMode: { preference: 'light', fallback: 'light', storageKey: 'hh-color-mode' },

  devServer: { port: 3000 },
  compatibilityDate: '2026-09-01',
  nitro: {
    // SPA: hanya satu cangkang (200.html). Tanpa folder per-rute, supaya Laravel yang menyajikan cangkang dan memasang CSP.
    prerender: { crawlLinks: false, routes: [] },
    devProxy: {
      '/api': { target: `${process.env.API_PROXY ?? 'http://127.0.0.1:8000'}/api`, changeOrigin: false },
      '/sanctum': { target: `${process.env.API_PROXY ?? 'http://127.0.0.1:8000'}/sanctum`, changeOrigin: false },
    },
  },

  vite: {
    plugins: [{
      // Pustaka long (bawaan TensorFlow.js) mencoba WebAssembly saat dimuat, padahal CSP melarangnya. Tanpa itu ia memakai hitungan JavaScript biasa.
      name: 'long-tanpa-wasm',
      transform: (code: string, id: string) => (/node_modules[\\/]long[\\/]/.test(id) ? code.replace(/try\s*\{\s*wasm = new WebAssembly[\s\S]*?catch \(e\) \{[^}]*\}/, '') : null),
    }],
  },

  eslint: { config: { stylistic: true } },

  // Semua ikon dibundel (termasuk yang tertulis di .ts seperti utils/nav.ts) dan tidak ada panggilan ke api.iconify.design.
  icon: { serverBundle: false, fallbackToApi: false, clientBundle: { scan: { globInclude: ['app/**/*.{vue,ts}'] } } },

  pwa: {
    registerType: 'autoUpdate',
    // Alamat yang disajikan server sendiri (papan TV, API) tidak boleh diambil alih aplikasi, kalau tidak muncul 404.
    workbox: {
      navigateFallbackDenylist: [/^\/tv/, /^\/api\//, /^\/sanctum\//, /^\/docs\//, /^\/up$/],
      // Model pembaca ubin diunduh sekali saja, dan hanya oleh yang membuka halaman foto. Isinya berubah berarti nama berkasnya ganti.
      runtimeCaching: [{ urlPattern: /\/ubin\/.*\.bin$/, handler: 'CacheFirst', options: { cacheName: 'ubin' } }],
    },
    manifest: { name: 'Huhu Haha Mahjong House', short_name: 'Huhu Haha', lang: 'id', theme_color: '#0F6E36', background_color: '#0F6E36', display: 'standalone', start_url: '/', scope: '/',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      ],
    },
  },
})
