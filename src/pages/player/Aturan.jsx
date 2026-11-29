import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { COMBOS, RULESETS, evaluateTiles } from '../../../shared/mahjong.js'
import { usePoll } from '../../lib/hooks.js'
import { TileRow } from '../../components/Tile.jsx'

const x = (t, n) => Array(n).fill(t)
// Contoh tangan per kombinasi. Dihitung langsung oleh mesin yang sama dengan meja, jadi totalnya pasti sesuai.
const EX = {
  1: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s6', 's7', 's8'], ['s3', 's4', 's5'], ['p5', 'p5']],
  2: [x('m2', 3), x('p5', 3), x('s7', 3), x('m9', 3), ['p3', 'p3']],
  3: [['p1', 'p2', 'p3'], ['p4', 'p5', 'p6'], x('p7', 3), x('dg', 3), ['wn', 'wn']],
  4: [['m1', 'm2', 'm3'], ['m4', 'm5', 'm6'], ['m7', 'm8', 'm9'], x('p5', 3), ['s3', 's3']],
  5: [x('p1', 3), x('s9', 3), x('dg', 3), x('wn', 3), ['ws', 'ws']],
  6: [x('dg', 3), x('dr', 3), ['m1', 'm2', 'm3'], ['s3', 's4', 's5'], ['dw', 'dw']],
  7: [['p1', 'p1'], ['p4', 'p4'], ['s3', 's3'], ['s5', 's5'], ['s7', 's7'], ['dr', 'dr'], ['we', 'we']],
  8: [['s1', 's2', 's3'], ['s2', 's3', 's4'], x('s5', 3), ['s6', 's7', 's8'], ['s9', 's9']],
  9: [x('dg', 3), x('dr', 3), x('dw', 3), ['m1', 'm2', 'm3'], ['s5', 's5']],
  10: [x('dg', 3), x('dw', 3), x('we', 3), x('ws', 3), ['ww', 'ww']],
  11: [x('p1', 3), x('s1', 3), x('s9', 3), x('m9', 3), ['m1', 'm1']],
  12: [x('we', 3), x('ws', 3), x('wn', 3), ['m1', 'm2', 'm3'], ['ww', 'ww']],
  13: [x('we', 3), x('ws', 3), x('ww', 3), x('wn', 3), ['s5', 's5']],
  14: [['p1', 'p9', 's1', 's9', 'm1', 'm1', 'm9'], ['dg', 'dr', 'dw'], ['we', 'ws', 'ww', 'wn']],
  15: [x('m1', 3), ['m2', 'm3', 'm4'], ['m5', 'm6', 'm7'], ['m8', 'm9', 'm9', 'm9'], ['m1']],
  16: [x('m2', 4), x('p5', 4), x('wn', 4), x('dr', 4), ['s3', 's3']],
  17: [['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s6', 's7', 's8'], x('s1', 3), ['s9', 's9']],
  20: [x('dr', 3), ['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s3', 's4', 's5'], ['s9', 's9']],
  21: [x('dw', 3), ['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s3', 's4', 's5'], ['s9', 's9']],
  22: [x('we', 3), ['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s3', 's4', 's5'], ['s9', 's9']],
  24: [['m2', 'm3', 'm4'], ['p5', 'p6', 'p7'], ['s6', 's7', 's8'], x('s1', 3), ['s8', 's8']],
  25: [['m1', 'm2', 'm3'], ['p4', 'jk', 'p6'], ['s7', 's8', 's9'], x('p5', 3), ['s3', 's3']],
  27: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s7', 's8', 's9'], x('we', 3), ['jk', 'jk']],
  28: [['m1', 'm2', 'm3'], ['p4', 'p5', 'p6'], ['s7', 's8', 's9'], x('jk', 3), ['s3', 's3']],
  29: [x('jk', 4)],
  30: [['f1']], 31: [['f2']], 32: [['f5', 'f6', 'f7', 'f8']], 33: [['f1', 'f2', 'f3', 'f4']], 34: [['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']],
}
const CTX = { 17: { selfDrawn: true, concealed: false }, 18: { concealed: true }, 1: { concealed: true }, 7: { concealed: true }, 14: { concealed: true }, 15: { concealed: true }, 19: { selfDrawn: true, concealed: true } }

function Combo({ c }) {
  const ex = EX[c.id]
  const flat = ex?.flat()
  const r = flat && flat.length >= 14 ? evaluateTiles(flat, { seatWind: 1, roundWind: 0, ...(CTX[c.id] || {}) }) : null
  return (
    <article className="rounded-3xl bg-white p-4 border-2 border-pos break-inside-avoid">
      <div className="flex items-start gap-3">
        <span className="size-8 shrink-0 rounded-full bg-pos grid place-items-center text-sm font-bold num">{c.id}</span>
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-extrabold leading-tight">{c.name}</h3>
          <p className="text-xs text-ink/60">{c.en} {c.han}</p>
        </div>
        <div className="text-right shrink-0">
          {c.vj ? <><span className="block rounded-full bg-ink text-tile px-2.5 py-0.5 text-sm font-bold">+{c.vj} <span className="text-[10px] font-normal">dengan joker</span></span><span className="block mt-1 rounded-full bg-bamboo/15 text-bamboo px-2.5 py-0.5 text-sm font-bold">+{c.v} <span className="text-[10px] font-normal">tanpa joker</span></span></>
            : <span className="rounded-full bg-ink text-tile px-2.5 py-0.5 text-sm font-bold">+{c.v}{c.per ? ` / ${c.per}` : ''}</span>}
        </div>
      </div>
      <p className="text-sm mt-2">{c.desc}</p>
      {c.x && <p className="text-xs text-ink/60 mt-1">Tidak digabung dengan no. {c.x.join(', ')}</p>}
      {ex && <div className="mt-3"><TileRow groups={ex} size={30} /></div>}
      {r?.ok && <p className="mt-3 rounded-xl bg-pos px-3 py-2 text-sm"><b>Contoh ini: {r.faan} poin.</b> <span className="text-ink/70">{r.lines.map((l) => `${l.name} ${l.points}`).join(', ')}</span></p>}
    </article>
  )
}

export default function Aturan() {
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const { data } = usePoll('/public/rules', 0)
  const key = sp.get('r') || data?.main || 'orama108'
  const rule = RULESETS[key] || RULESETS.orama108
  const groups = [...new Set(COMBOS.map((c) => c.group))]
  return (
    <div className="min-h-full bg-pos print:bg-white">
      <div className="mx-auto max-w-6xl px-4 py-5">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button onClick={() => nav(-1)} className="btn btn-soft"><ArrowLeft size={16} /> Kembali</button>
          <button onClick={() => window.print()} className="btn btn-soft"><Printer size={16} /> Cetak</button>
        </div>
        <div className="print-area">
          <p className="mt-6 text-sm font-semibold text-felt">{data?.venue || 'Huhu Haha'}</p>
          <h1 className="text-5xl font-extrabold leading-none mt-1">Panduan {rule.name}</h1>
          <p className="mt-3 max-w-2xl">{rule.summary}</p>
          <div className="flex flex-wrap gap-2 mt-4 print:hidden">
            {Object.values(RULESETS).map((r) => <button key={r.key} onClick={() => nav(`/aturan?r=${r.key}`, { replace: true })} className={`rounded-full px-4 py-2 text-sm font-semibold ${r.key === key ? 'bg-felt text-tile' : 'bg-white'}`}>{r.name}{r.key === data?.main ? ' · aturan utama' : ''}</button>)}
          </div>

          {key === 'orama108' && <>
            <section className="mt-8 grid md:grid-cols-2 gap-4">
              <div className="rounded-3xl bg-felt text-tile p-5">
                <h2 className="text-2xl font-extrabold">Konversi poin ke skor</h2>
                <table className="w-full mt-3 text-sm">
                  <thead><tr className="text-left text-tile/70"><th className="py-1">Cara menang</th><th>Pemenang</th><th>Pembuang</th><th>Lainnya</th></tr></thead>
                  <tbody>
                    <tr className="border-t border-tile/15"><td className="py-2">Menang sendiri 自摸</td><td className="font-bold">8× poin</td><td>-</td><td>0</td></tr>
                    <tr className="border-t border-tile/15"><td className="py-2">Makan buangan 胡</td><td className="font-bold">6× poin</td><td>0</td><td>1× poin</td></tr>
                  </tbody>
                </table>
                <p className="text-sm text-tile/80 mt-3">Skor hanya bertambah, tidak ada yang berkurang. Minimal 5 poin untuk menang. Semua poin kombinasi dijumlah tanpa batas.</p>
              </div>
              <div className="rounded-3xl bg-white p-5">
                <h2 className="text-2xl font-extrabold">Aturan rumah</h2>
                <ul className="mt-2 space-y-2 text-sm list-disc pl-5">
                  <li>Kong terbuka +3 dan kong tertutup +6 langsung ke pemiliknya, siapa pun yang menang, juga saat seri.</li>
                  <li>Salah hu, salah chi, pong, kong, atau membuka dinding: setiap pemain lain +5, pelanggar 0 dan tidak boleh menang di hand itu.</li>
                  <li>Satu babak 8 hand. Dealer selalu pindah ke pemain di kanannya, juga saat dealer menang atau seri.</li>
                  <li>Seri berarti skor 0 untuk semua. Kong di hand itu tetap dihitung.</li>
                  <li>Joker harus tetap tertutup. Membuang joker, atau chi dan pong dengan joker dari buangan, membuat tangan mati.</li>
                  <li>Yang tidak ada di daftar tidak dapat poin.</li>
                </ul>
              </div>
            </section>
            {groups.map((g) => (
              <section key={g} className="mt-8">
                <h2 className="text-2xl font-extrabold mb-3">{g}</h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{COMBOS.filter((c) => c.group === g).map((c) => <Combo key={c.id} c={c} />)}</div>
              </section>
            ))}
          </>}
          {key !== 'orama108' && (
            <section className="mt-8 rounded-3xl bg-white p-5 max-w-2xl">
              <h2 className="text-2xl font-extrabold">Cara hitung</h2>
              <p className="mt-2">{rule.summary}</p>
              {key === 'chicken' && <p className="mt-2 text-sm text-ink/70">Bertiga: menang sendiri +12, makan buangan +10. Seri 0. Game Chicken tidak masuk peringkat utama bila aturan utama venue berbeda.</p>}
            </section>
          )}
          <p className="text-center text-sm text-ink/60 mt-10">Hanya untuk menghitung skor permainan, bukan taruhan.</p>
        </div>
      </div>
    </div>
  )
}
