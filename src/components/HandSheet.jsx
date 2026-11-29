// Catat hand: pemenang, cara menang, ubin atau kombinasi, pertanyaan yang mengubah skor, hasil.
// Dipakai di HP pemain dan di panel staf. Server tetap menghitung ulang semuanya.
import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Minus, Plus, X } from 'lucide-react'
import { COMBOS, SUITS, WINDS, DRAGONS, FLOWERS, WIND_NAMES, WIND_HAN, evaluateTiles, scoreCombos, handScores, questionsFor, sortTiles, instantHand } from '../../shared/mahjong.js'
import { MTile, TileRow } from './Tile.jsx'

export function Sheet({ title, sub, onClose, children, footer, dark }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`w-full sm:max-w-lg max-h-[94vh] flex flex-col rounded-t-3xl sm:rounded-3xl ${dark ? 'bg-felt-deep text-tile' : 'bg-white text-ink'}`}>
        <div className="px-5 pt-3 pb-2">
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-current opacity-20 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-2xl font-extrabold leading-tight">{title}</h2>{sub && <p className="text-sm opacity-75">{sub}</p>}</div>
            <button onClick={onClose} aria-label="Tutup" className="size-10 shrink-0 grid place-items-center rounded-full bg-current/10"><X size={20} /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-current/10">{footer}</div>}
      </div>
    </div>
  )
}

const SEAT_TONE = ['border-l-bamboo', 'border-l-blue-dot', 'border-l-red-dot', 'border-l-gold']
function SeatPick({ seats, value, onPick, exclude }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {seats.map((s) => (
        <button key={s.seat} disabled={s.empty || exclude === s.seat} onClick={() => onPick(s.seat)}
          className={`text-left rounded-2xl border-2 border-l-8 ${SEAT_TONE[s.seat]} p-3 disabled:opacity-35 ${value === s.seat ? 'border-felt bg-felt/10' : 'border-pos bg-white'}`}>
          <b className="block truncate">{s.name}</b>
          <span className="text-sm text-ink/70">{WIND_NAMES[s.wind]} {WIND_HAN[s.wind]}{s.dealer ? ', dealer' : ''}</span>
        </button>
      ))}
    </div>
  )
}

const PICK_TABS = [
  ['angka', 'Angka', [...SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => s + n))]],
  ['honor', 'Angin dan naga', [...WINDS, ...DRAGONS]],
  ['bunga', 'Bunga', FLOWERS],
  ['joker', 'Joker', ['jk']],
]
const SUIT_NAME = { m: 'Karakter 萬', p: 'Bulat 筒', s: 'Bambu 條' }

function TilePicker({ tiles, setTiles }) {
  const [tab, setTab] = useState('angka')
  const counts = useMemo(() => tiles.reduce((a, t) => ({ ...a, [t]: (a[t] || 0) + 1 }), {}), [tiles])
  const body = tiles.filter((t) => !FLOWERS.includes(t))
  const max = (t) => (t === 'jk' ? 4 : FLOWERS.includes(t) ? 1 : 4)
  const add = (t) => { if ((counts[t] || 0) < max(t) && body.length < 18) setTiles(sortTiles([...tiles, t])) }
  const remove = (i) => setTiles(tiles.filter((_, j) => j !== i))
  const list = PICK_TABS.find((x) => x[0] === tab)[2]
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-semibold"><span className="num">{body.length}</span> dari 14 ubin{body.length > 14 ? `, ${body.length - 14} kuartet` : ''}</p>
        {tiles.length > 0 && <button className="text-sm underline" onClick={() => setTiles([])}>Kosongkan</button>}
      </div>
      <div className="min-h-16 rounded-2xl bg-pos p-2 flex flex-wrap gap-1 items-end">
        {tiles.length ? tiles.map((t, i) => <MTile key={i} t={t} size={40} onClick={() => remove(i)} label={`Hapus ${t}`} />) : <p className="text-sm text-ink/60 p-2">Ketuk ubin di bawah untuk menambah. Ketuk ubin di sini untuk menghapus.</p>}
      </div>
      <div className="flex gap-1 mt-3 overflow-x-auto" role="tablist">
        {PICK_TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${tab === k ? 'bg-ink text-tile' : 'bg-pos'}`}>{l}</button>)}
      </div>
      {tab === 'angka' ? SUITS.map((s) => (
        <div key={s} className="mt-3">
          <p className="text-xs font-semibold text-ink/60 mb-1">{SUIT_NAME[s]}</p>
          <div className="grid grid-cols-9 gap-1 justify-items-center">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <MTile key={n} t={s + n} size={42} onClick={() => add(s + n)} badge={counts[s + n]} dim={(counts[s + n] || 0) >= 4} />)}</div>
        </div>
      )) : <div className="mt-3 flex flex-wrap gap-2">{list.map((t) => <MTile key={t} t={t} size={52} onClick={() => add(t)} badge={counts[t]} dim={(counts[t] || 0) >= max(t)} />)}</div>}
    </div>
  )
}

const GROUPS = [...new Set(COMBOS.map((c) => c.group))]
function ComboPicker({ picks, setPicks, jokers, setJokers, selfDrawn }) {
  const toggle = (id) => setPicks({ ...picks, [id]: picks[id] ? 0 : 1 })
  const step = (id, d) => setPicks({ ...picks, [id]: Math.max(0, Math.min(8, (picks[id] || 0) + d)) })
  return (
    <div className="space-y-4">
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-pos p-3">
        <span className="text-sm font-semibold">Joker di tangan menang</span>
        <span className="flex items-center gap-2">
          <button className="size-9 rounded-full bg-white grid place-items-center" onClick={() => setJokers(Math.max(0, jokers - 1))} aria-label="Kurangi joker"><Minus size={16} /></button>
          <b className="num w-4 text-center">{jokers}</b>
          <button className="size-9 rounded-full bg-white grid place-items-center" onClick={() => setJokers(Math.min(4, jokers + 1))} aria-label="Tambah joker"><Plus size={16} /></button>
        </span>
      </label>
      {GROUPS.map((g) => (
        <div key={g}>
          <p className="text-xs font-semibold text-ink/60 mb-1">{g}</p>
          <ul className="divide-y divide-pos rounded-2xl border-2 border-pos">
            {COMBOS.filter((c) => c.group === g && !c.instant && !(selfDrawn === false && [17, 19].includes(c.id))).map((c) => {
              const v = c.vj && jokers > 0 ? c.vj : c.v
              return (
                <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                  {c.per ? (
                    <span className="flex items-center gap-1">
                      <button className="size-8 rounded-full bg-pos grid place-items-center" onClick={() => step(c.id, -1)} aria-label={`Kurangi ${c.name}`}><Minus size={14} /></button>
                      <b className="num w-4 text-center">{picks[c.id] || 0}</b>
                      <button className="size-8 rounded-full bg-pos grid place-items-center" onClick={() => step(c.id, 1)} aria-label={`Tambah ${c.name}`}><Plus size={14} /></button>
                    </span>
                  ) : (
                    <input type="checkbox" className="size-5 accent-[#138A3F]" checked={!!picks[c.id]} onChange={() => toggle(c.id)} aria-label={c.name} />
                  )}
                  <span className="flex-1 min-w-0"><b className="text-sm">{c.name}</b> <span className="text-xs text-ink/60">{c.han}</span></span>
                  <span className="text-sm font-bold num">+{v}{c.per ? `/${c.per}` : ''}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Lines({ result }) {
  return (
    <ul className="space-y-1">
      {result.lines.map((l) => <li key={l.id} className="flex justify-between gap-2 text-sm"><span>{l.name} <span className="text-ink/50">{l.han}</span>{l.n > 1 ? ` ×${l.n}` : ''}</span><b className="num">{l.points}</b></li>)}
    </ul>
  )
}

// game: tampilan game dari server. onSave(input) mengirim ke server.
export default function HandSheet({ game, onClose, onSave }) {
  const seats = game.seats
  const rule = game.rule
  const [step, setStep] = useState(1)
  const [winner, setWinner] = useState(null)
  const [selfDrawn, setSelfDrawn] = useState(null)
  const [from, setFrom] = useState(null)
  const [mode, setMode] = useState('tiles')
  const [tiles, setTiles] = useState([])
  const [picks, setPicks] = useState({})
  const [jokers, setJokers] = useState(0)
  const [instant, setInstant] = useState(null)
  const [answers, setAnswers] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const w = seats.find((s) => s.seat === winner)
  const ctx = { selfDrawn: !!selfDrawn, seatWind: w?.wind ?? 0, roundWind: game.position.round_wind }
  const tileResult = useMemo(() => (tiles.length ? evaluateTiles(tiles, { ...ctx, concealed: !!answers.concealed, noFlowers: !!answers.noFlowers }) : null), [tiles, answers, winner, selfDrawn])
  const questions = useMemo(() => (tileResult?.ok ? questionsFor(tiles, ctx) : []), [tileResult?.ok, tiles, winner, selfDrawn])
  const comboResult = useMemo(() => {
    const p = { ...picks }
    if (selfDrawn && !p[19]) p[17] = 1
    if (!selfDrawn) { delete p[17]; delete p[19] }
    return scoreCombos(p, { jokers })
  }, [picks, jokers, selfDrawn])
  const result = !rule.faan ? { faan: 0, lines: [] } : instant ? instantHand(instant) : mode === 'tiles' ? (tileResult?.ok ? tileResult : null) : comboResult
  const scores = result ? handScores(game.ruleset, { winner, from: selfDrawn ? null : from, faan: result.faan }) : null
  const tooLow = rule.faan && result && result.faan < rule.min
  const input = { kind: 'menang', winner, from: selfDrawn ? null : from,
    input: instant ? { mode: 'instant', instant } : mode === 'tiles' ? { mode: 'tiles', tiles, concealed: !!answers.concealed, noFlowers: !!answers.noFlowers } : { mode: 'combos', picks, jokers } }
  const save = async () => {
    setBusy(true); setErr('')
    try { await onSave(input); onClose() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const stepsAll = rule.faan ? ['Pemenang', 'Ubin', 'Pertanyaan', 'Hasil'] : ['Pemenang', 'Hasil']
  const stepIndex = rule.faan ? step : step === 1 ? 1 : 2
  const back = () => setStep(step === 4 ? (!rule.faan ? 1 : questions.length && mode === 'tiles' && !instant ? 3 : 2) : Math.max(1, step - 1))
  const next = () => {
    if (step === 1) setStep(rule.faan ? 2 : 4)
    else if (step === 2) setStep(mode === 'tiles' && !instant && questions.length ? 3 : 4)
    else if (step === 3) setStep(4)
  }
  const canNext = step === 1 ? winner !== null && selfDrawn !== null && (selfDrawn || from !== null)
    : step === 2 ? !!result && (mode !== 'tiles' || instant || tileResult?.ok)
      : step === 3 ? questions.every((q) => answers[q.key] !== undefined) : true

  return (
    <Sheet title="Catat hand" sub={`${game.table?.name || 'Meja'} · Putaran ${game.position.wind_name} · hand ${game.position.no}`} onClose={onClose}
      footer={
        <div className="space-y-2">
          {err && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold">{err}</p>}
          {step < 4
            ? <button disabled={!canNext} onClick={next} className="btn btn-main w-full py-3.5 text-lg">Lanjut</button>
            : <button disabled={busy || !result || tooLow} onClick={save} className="btn btn-main w-full py-3.5 text-lg"><Check size={20} /> Simpan hand</button>}
        </div>
      }>
      <ol className="flex gap-1 mb-4" aria-label="Langkah">
        {stepsAll.map((s, i) => <li key={s} className={`flex-1 border-t-4 pt-1 text-xs font-semibold ${i + 1 <= stepIndex ? 'border-felt' : 'border-pos text-ink/50'}`}>{i + 1}. {s}</li>)}
      </ol>
      {step > 1 && <button onClick={back} className="flex items-center gap-1 text-sm font-semibold mb-3"><ArrowLeft size={16} /> Kembali</button>}

      {step === 1 && (
        <div className="space-y-4">
          <div><h3 className="text-lg font-bold mb-2">Siapa yang menang?</h3><SeatPick seats={seats} value={winner} onPick={(s) => { setWinner(s); if (from === s) setFrom(null) }} /></div>
          {winner !== null && (
            <div>
              <h3 className="text-lg font-bold mb-2">{w?.name} menang dari mana?</h3>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setSelfDrawn(true)} className={`rounded-2xl border-2 p-3 text-left ${selfDrawn === true ? 'border-felt bg-felt/10' : 'border-pos'}`}><b>Tarik sendiri</b><span className="block text-xs text-ink/70">Ubin menang dari dinding</span></button>
                <button onClick={() => setSelfDrawn(false)} className={`rounded-2xl border-2 p-3 text-left ${selfDrawn === false ? 'border-felt bg-felt/10' : 'border-pos'}`}><b>Makan buangan</b><span className="block text-xs text-ink/70">Lalu pilih siapa yang buang</span></button>
              </div>
            </div>
          )}
          {selfDrawn === false && <div><h3 className="text-lg font-bold mb-2">Siapa yang membuang?</h3><SeatPick seats={seats} value={from} onPick={setFrom} exclude={winner} /></div>}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {selfDrawn && (
            <div className="grid grid-cols-2 gap-2">
              {[['4joker', '4 Joker', 'Menang instan, +10'], ['8bunga', '8 Bunga', 'Menang instan, +10']].map(([k, t, d]) => (
                <button key={k} onClick={() => setInstant(instant === k ? null : k)} className={`rounded-2xl border-2 p-3 text-left ${instant === k ? 'border-felt bg-felt/10' : 'border-pos'}`}><b>{t}</b><span className="block text-xs text-ink/70">{d}</span></button>
              ))}
            </div>
          )}
          {!instant && <>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-pos p-1">
              {[['tiles', 'Ketuk ubin'], ['combos', 'Pilih kombinasi']].map(([k, l]) => <button key={k} onClick={() => setMode(k)} className={`rounded-full py-2 font-semibold ${mode === k ? 'bg-ink text-tile' : ''}`}>{l}</button>)}
            </div>
            {mode === 'tiles' ? <TilePicker tiles={tiles} setTiles={setTiles} /> : <ComboPicker picks={picks} setPicks={setPicks} jokers={jokers} setJokers={setJokers} selfDrawn={selfDrawn} />}
            {mode === 'tiles' && tileResult && (
              tileResult.ok
                ? <div className="rounded-2xl bg-felt/10 p-3"><p className="font-bold mb-1">Terbaca {tileResult.faan} poin{tooLow ? `, kurang dari ${rule.min}` : ''}</p><Lines result={tileResult} /></div>
                : <p className="text-sm rounded-xl bg-pos p-3">{tileResult.reason}</p>
            )}
          </>}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm">Jawaban di bawah mengubah skor, jadi kami tanya dulu. Yang lain sudah terbaca dari ubin.</p>
          {questions.map((q) => {
            const text = q.key === 'concealed'
              ? ['Ada pong, chi, atau kong yang sudah dibuka di meja?', ['Belum ada, semua masih di tangan', false], ['Ada yang sudah dibuka', true]]
              : ['Pernah dapat bunga di hand ini?', ['Tidak pernah', false], ['Pernah', true]]
            const [label, a, b] = text
            const val = (opt) => (q.key === 'concealed' ? !opt[1] : !opt[1])
            return (
              <div key={q.key}>
                <h3 className="font-bold mb-2">{label}</h3>
                <div className="grid gap-2">
                  {[a, b].map((opt) => {
                    const v = val(opt)
                    const f = v ? q.yes : q.no
                    return (
                      <button key={opt[0]} onClick={() => setAnswers({ ...answers, [q.key]: v })} className={`rounded-2xl border-2 p-3 flex items-center justify-between text-left ${answers[q.key] === v ? 'border-felt bg-felt/10' : 'border-pos'}`}>
                        <span>{opt[0]}</span><b className="num">{f} poin</b>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-felt text-tile p-4">
            <p className="text-sm opacity-80">{w?.name} {selfDrawn ? 'tarik sendiri' : `makan buangan ${seats.find((s) => s.seat === from)?.name}`}</p>
            {rule.faan && <p className="font-display text-5xl font-extrabold num">{result?.faan ?? 0}<span className="text-xl"> poin</span></p>}
            {mode === 'tiles' && !instant && tiles.length > 0 && <div className="mt-2"><TileRow tiles={tiles} size={26} /></div>}
          </div>
          {tooLow && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold">Minimal {rule.min} poin untuk menang. Kalau ini salah hu, catat sebagai penalti dari menu Lainnya.</p>}
          {result?.lines?.length > 0 && <div><h3 className="font-bold mb-1">Hitungan</h3><Lines result={result} /></div>}
          {scores && (
            <div>
              <h3 className="font-bold mb-1">Skor hand ini</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {seats.map((s) => <div key={s.seat} className={`rounded-xl p-2 text-center ${scores[s.seat] > 0 ? 'bg-bamboo/15' : scores[s.seat] < 0 ? 'bg-red-dot/10' : 'bg-pos'}`}><span className="block text-xs truncate">{s.name}</span><b className="num">{scores[s.seat] > 0 ? '+' : ''}{scores[s.seat]}</b></div>)}
              </div>
              <p className="text-xs text-ink/60 mt-2">{rule.key === 'orama108' ? (selfDrawn ? 'Menang sendiri: pemenang 8× poin, pemain lain 0.' : 'Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×.') : ''}</p>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}

export function KongSheet({ game, seat, onClose, onSave }) {
  const s = game.seats.find((x) => x.seat === seat)
  const [err, setErr] = useState('')
  const go = async (kong) => { try { await onSave({ kind: 'kong', seat, kong }); onClose() } catch (e) { setErr(e.message) } }
  return (
    <Sheet title={`Kong ${s?.name}`} sub="Langsung dapat poin, siapa pun yang menang nanti." onClose={onClose}>
      {err && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold mb-2">{err}</p>}
      <div className="grid gap-2">
        <button onClick={() => go('terbuka')} className="rounded-2xl border-2 border-pos p-4 flex justify-between items-center text-left"><span><b>Kong terbuka</b><span className="block text-sm text-ink/70">Dari buangan, atau pong jadi kong</span></span><b className="text-xl num">+3</b></button>
        <button onClick={() => go('tertutup')} className="rounded-2xl border-2 border-pos p-4 flex justify-between items-center text-left"><span><b>Kong tertutup</b><span className="block text-sm text-ink/70">Empat ubin dari tangan sendiri</span></span><b className="text-xl num">+6</b></button>
      </div>
    </Sheet>
  )
}

export function PenaltySheet({ game, onClose, onSave }) {
  const [seat, setSeat] = useState(null)
  const [note, setNote] = useState('Salah hu')
  const [err, setErr] = useState('')
  return (
    <Sheet title="Catat penalti" sub="Pelanggar 0, setiap pemain lain +5. Pelanggar tidak boleh menang di hand ini." onClose={onClose}
      footer={<button disabled={seat === null} className="btn btn-main w-full py-3" onClick={async () => { try { await onSave({ kind: 'penalti', seat, note }); onClose() } catch (e) { setErr(e.message) } }}>Simpan penalti</button>}>
      {err && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold mb-2">{err}</p>}
      <SeatPick seats={game.seats} value={seat} onPick={setSeat} />
      <div className="flex flex-wrap gap-1.5 mt-3">{['Salah hu', 'Salah chi, pong, atau kong', 'Membuka dinding', 'Pelanggaran sedang'].map((n) => <button key={n} onClick={() => setNote(n)} className={`rounded-full px-3 py-1.5 text-sm ${note === n ? 'bg-ink text-tile' : 'bg-pos'}`}>{n}</button>)}</div>
    </Sheet>
  )
}

export function ManualSheet({ game, onClose, onSave }) {
  const [v, setV] = useState(['', '', '', ''])
  const [err, setErr] = useState('')
  const sum = v.reduce((a, x) => a + (+x || 0), 0)
  return (
    <Sheet title="Skor ronde" sub="Isi skor tiap pemain. Totalnya harus nol." onClose={onClose}
      footer={<button disabled={sum !== 0 || v.every((x) => !x)} className="btn btn-main w-full py-3" onClick={async () => { try { await onSave({ kind: 'manual', scores: v.map((x) => +x || 0) }); onClose() } catch (e) { setErr(e.message) } }}>Simpan ronde</button>}>
      {err && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold mb-2">{err}</p>}
      <div className="space-y-2">{game.seats.map((s, i) => (
        <label key={s.seat} className="flex items-center gap-3"><span className="flex-1 font-semibold">{s.name}</span>
          <input className="field num !w-32 text-right" inputMode="numeric" value={v[i]} onChange={(e) => setV(v.map((x, j) => (j === i ? e.target.value.replace(/[^\d-]/g, '') : x)))} aria-label={`Skor ${s.name}`} /></label>
      ))}</div>
      <p className={`mt-3 font-bold ${sum ? 'text-red-dot' : 'text-bamboo'}`}>Total {sum}</p>
    </Sheet>
  )
}
