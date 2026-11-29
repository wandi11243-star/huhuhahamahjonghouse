import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
// Membangun aplikasi asli dengan server yang berjalan di dalam browser, untuk file HTML demo.
export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: { alias: [
    { find: 'hono/cookie', replacement: here('./src/demo/cookie.js') },
    { find: /^\.\/crypto\.js$/, replacement: here('./src/demo/crypto.js') },
    // SQLite versi JavaScript murni (tanpa WebAssembly), supaya jalan juga di browser dalam aplikasi dan halaman berbatas ketat.
    ...(process.env.HH_ASM ? [{ find: 'sql.js/dist/sql-wasm-inline.js', replacement: here('./node_modules/sql.js/dist/sql-asm.js') }] : []),
  ] },
  build: { outDir: 'dist-demo', assetsInlineLimit: 1e8, cssCodeSplit: false, rollupOptions: { input: 'demo.html' } },
})
