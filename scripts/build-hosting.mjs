// Menyiapkan folder deploy-out/ untuk hosting cPanel (Rumahweb):
//   deploy-out/app.js        server + API dalam satu file (tanpa npm install di hosting)
//   deploy-out/public/       hasil build React (npm run build)
//   deploy-out/package.json  penanda CommonJS untuk Passenger
import { build } from 'esbuild'
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'

if (!existsSync('dist/index.html')) throw new Error('Jalankan npm run build dulu.')
rmSync('deploy-out', { recursive: true, force: true })
mkdirSync('deploy-out/tmp', { recursive: true })
await build({
  entryPoints: ['server/node.js'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: 'deploy-out/app.js',
  loader: { '.sql': 'text' },
  define: { 'import.meta.url': 'undefined' },
  logLevel: 'warning',
})
cpSync('dist', 'deploy-out/public', { recursive: true })
writeFileSync('deploy-out/package.json', JSON.stringify({ name: 'huhuhaha', private: true, main: 'app.js', engines: { node: '>=22.13' } }, null, 2))
// Passenger memulai ulang aplikasi setiap kali file ini berubah.
writeFileSync('deploy-out/tmp/restart.txt', new Date().toISOString())
console.log('deploy-out siap')
