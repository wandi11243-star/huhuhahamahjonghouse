import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BellRing, BookOpen, ChevronDown, ChevronRight, Clock, Flag, MoreHorizontal, Plus, ReceiptText, ScanLine, UserPlus, UtensilsCrossed } from 'lucide-react'
import { api, post, jam } from '../../lib/api.js'
import { usePoll, useNow } from '../../lib/hooks.js'
import { WIND_HAN, WIND_NAMES } from '../../../shared/mahjong.js'
import HandSheet, { KongSheet, ManualSheet, PenaltySheet, Sheet } from '../../components/HandSheet.jsx'
import { TileRow } from '../../components/Tile.jsx'
import { Felt, Notice, TileAvatar, Wordmark } from './ui.jsx'
import { MiniBoard } from './Ranking.jsx'

const fmt = (n) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
const SEAT_BAR = ['bg-bamboo', 'bg-blue-dot', 'bg-red-dot', 'bg-gold']

// Meja dilihat dari kursi sendiri: kamu di bawah, kanan pemain berikutnya, lalu seberang, lalu kiri.
function arrange(seats, me) {
  const base = me ?? 0
  const at = (k) => seats.find((s) => s.seat === (base + k) % 4)
  return { bottom: at(0), right: at(1), top: at(2), left: at(3) }
}

function SeatCard({ s, onSit, onGuest, canSit, canGuest }) {
  if (s.empty) {
    return (
      <div className="h-full rounded-2xl border-2 border-dashed border-tile/30 p-3 flex flex-col items-center justify-center gap-2 text-center">
        <span className="text-xs text-tile/70">Kursi {s.seat + 1} · {WIND_NAMES[s.wind]} {WIND_HAN[s.wind]}</span>
        {canSit && <button onClick={onSit} className="btn btn-gold py-1.5 text-sm">Duduk di sini</button>}
        {canGuest && <button onClick={onGuest} className="text-sm underline">Isi tamu</button>}
      </div>
    )
  }
  return (
    <div className={`h-full tile relative overflow-hidden p-3 ${s.you ? 'ring-4 ring-gold' : ''}`}>
      <span className={`absolute left-0 inset-y-0 w-1.5 ${SEAT_BAR[s.seat]}`} aria-hidden />
      <div className="flex items-center gap-2">
        {s.avatar ? <TileAvatar id={s.avatar} size={26} /> : <span className="size-6 rounded-md bg-tile-dim grid place-items-center text-xs font-bold" aria-hidden>T</span>}
        <b className="truncate flex-1">{s.name}</b>
      </div>
      <div className="flex items-center gap-1.5 mt-1 text-xs">
        <span className="font-serif font-bold text-base leading-none">{WIND_HAN[s.wind]}</span><span>{WIND_NAMES[s.wind]}</span>
        {s.dealer && <span className="rounded-full bg-felt text-tile px-2 py-0.5 font-bold">Dealer</span>}
        {s.you && <span className="rounded-full bg-gold px-2 py-0.5 font-bold">Kamu</span>}
        {s.guest && <span className="rounded-full bg-tile-dim px-2 py-0.5">Tamu</span>}
      </div>
      <p className={`font-display font-extrabold num text-4xl leading-none mt-2 ${s.total > 0 ? 'text-bamboo' : s.total < 0 ? 'text-red-dot' : ''}`}>{fmt(s.total)}</p>
    </div>
  )
}

function Board({ game, me, started, onSit, onGuest, canSit, canGuest }) {
  const now = useNow(30000)
  const p = arrange(game.seats, me)
  const card = (s) => <SeatCard s={s} onSit={() => onSit(s.seat)} onGuest={() => onGuest(s.seat)} canSit={canSit} canGuest={canGuest} />
  return (
    <section aria-label="Skor meja" className="relative rounded-[28px] bg-table p-3 shadow-[inset_0_0_0_6px_#0B5E2B,inset_0_0_40px_rgba(0,0,0,.35)]">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1fr_1.1fr_1fr] sm:grid-rows-[auto_auto_auto]">
        <div className="sm:col-start-2 sm:row-start-1">{card(p.top)}</div>
        <div className="sm:col-start-1 sm:row-start-2">{card(p.left)}</div>
        <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-2 order-first sm:order-none rounded-2xl bg-felt grid place-items-center py-3 text-center">
          <div>
            <p className="font-serif text-5xl font-bold text-gold leading-none" aria-hidden>{WIND_HAN[game.position.round_wind]}</p>
            <p className="text-sm font-semibold mt-1">Putaran {game.position.wind_name}</p>
            {game.rule.faan || game.rule.key === 'chicken' ? <p className="text-xs text-tile/75 num">Hand {game.position.in_babak}/{game.position.per}</p> : <p className="text-xs text-tile/75">Ronde {game.position.no}</p>}
            <p className="text-xs text-tile/75 flex items-center gap-1 justify-center mt-1"><Clock size={12} aria-hidden /> {Math.max(0, Math.round((now - (started || game.started_at)) / 60000))} menit</p>
          </div>
        </div>
        <div className="sm:col-start-3 sm:row-start-2">{card(p.right)}</div>
        <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-3">{card(p.bottom)}</div>
      </div>
    </section>
  )
}

function HandItem({ h, seats, onCancel }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="rounded-2xl bg-felt-deep p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold"><span className="text-tile/60 num">#{h.no}</span> {h.title}{h.faan ? <span className="text-tile/70"> · {h.faan} poin</span> : null}</p>
          <p className="text-xs text-tile/60">{jam(h.at)}{h.by ? `, dicatat ${h.by}` : ''}{h.status === 'tunda' ? '' : ''}</p>
        </div>
        {h.status === 'tunda' && <span className="shrink-0 rounded-full bg-gold text-ink px-2 py-0.5 text-xs font-bold">Menunggu cek staf</span>}
        {h.status === 'batal' && <span className="shrink-0 rounded-full bg-tile/20 px-2 py-0.5 text-xs">Dibatalkan</span>}
      </div>
      <div className={`grid grid-cols-4 gap-1 mt-2 ${h.status === 'batal' ? 'opacity-40 line-through' : ''}`}>
        {seats.map((s) => <span key={s.seat} className={`rounded-lg py-1 text-center text-sm font-bold num ${h.scores[s.seat] > 0 ? 'bg-bamboo text-white' : h.scores[s.seat] < 0 ? 'bg-red-dot text-white' : 'bg-felt'}`}>{fmt(h.scores[s.seat])}</span>)}
      </div>
      {(h.lines.length > 0 || h.tiles) && (
        <button onClick={() => setOpen(!open)} className="text-sm mt-2 flex items-center gap-1 text-tile/85">{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Lihat hitungan</button>
      )}
      {open && (
        <div className="mt-2 rounded-xl bg-tile text-ink p-3 space-y-2">
          {h.tiles && <TileRow tiles={h.tiles} size={26} />}
          <ul className="text-sm">{h.lines.map((l) => <li key={l.id} className="flex justify-between"><span>{l.name}{l.n > 1 ? ` ×${l.n}` : ''}</span><b className="num">{l.points}</b></li>)}</ul>
        </div>
      )}
      {onCancel && <button onClick={onCancel} className="text-sm underline mt-2 text-tile/85">Batalkan hand ini</button>}
    </li>
  )
}

export default function Meja() {
  const { code: param } = useParams()
  const nav = useNavigate()
  const [code, setCode] = useState(param || null)
  const [err, setErr] = useState('')
  const [sheet, setSheet] = useState(null)
  useEffect(() => {
    if (param) { setCode(param); return }
    api('/member/me').then((m) => (m.active_table ? nav(`/m/${m.active_table}`, { replace: true }) : setCode(''))).catch(() => setCode(''))
  }, [param])
  const { data, reload } = usePoll(code ? `/play/table/${code}` : null, 4000)
  const act = async (fn) => { setErr(''); try { await fn(); await reload() } catch (e) { setErr(e.message) } }
  if (code === '') return <NoTable />
  if (!data) return <Felt><Wordmark /></Felt>
  const g = data.game
  const me = g?.seats.find((s) => s.you)?.seat
  const seated = me !== undefined
  const live = g?.hands.filter((h) => h.status !== 'batal') || []
  const lastMine = g?.hands.find((h) => h.status !== 'batal')
  const record = (input) => post('/play/hand', { code, ...input }).then(reload)
  const canRecord = seated && g?.status === 'main'

  return (
    <div className="min-h-full bg-festive text-tile">
      <div className="mx-auto max-w-5xl px-4 pt-4 pb-40 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div>
          <header className="flex items-center justify-between gap-3">
            <div><Wordmark size="text-xl" /><p className="text-xs text-tile/70">{data.venue}</p></div>
            {data.me ? <Link to="/" className="flex items-center gap-2 rounded-full bg-felt-deep pl-1 pr-3 py-1 text-sm font-semibold"><TileAvatar id={data.me.avatar} size={24} /> {data.me.nickname}</Link>
              : <Link to={`/masuk?next=/m/${code}`} className="btn btn-gold py-1.5 text-sm">Masuk</Link>}
          </header>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-tile/70">{data.table.type}</p>
              <h1 className="text-4xl font-extrabold leading-none">{data.table.name}</h1>
            </div>
            {g && <Link to={`/aturan?r=${g.ruleset}`} className="rounded-full bg-felt-deep px-3 py-1.5 text-xs font-semibold flex items-center gap-1"><BookOpen size={14} /> {g.rule.short}</Link>}
          </div>
          <div className="mt-3"><Notice>{err}</Notice></div>

          {!data.running && !g && <p className="mt-4 rounded-2xl bg-felt-deep p-4">Meja ini belum dibuka. Minta kasir membuka meja, lalu scan lagi.</p>}
          {g && (
            <div className="mt-4">
              <Board game={g} me={me} started={data.started_at}
                canSit={!!data.me && !seated && data.running} canGuest={seated}
                onSit={(seat) => act(() => post('/play/join', { code, seat }))}
                onGuest={(seat) => setSheet({ kind: 'guest', seat })} />
              {data.me && !seated && <p className="mt-3 text-sm text-tile/80">Ketuk kursi kosong untuk duduk. Skormu masuk peringkat setelah duduk.</p>}
            </div>
          )}
          {!g && data.running && (
            <div className="mt-4 rounded-2xl bg-felt-deep p-4">
              <p className="font-semibold">Meja sudah dibuka. Belum ada yang duduk.</p>
              {data.me ? <button className="btn btn-gold mt-3" onClick={() => act(() => post('/play/join', { code }))}>Duduk dan mulai</button>
                : <Link to={`/masuk?next=/m/${code}`} className="btn btn-gold mt-3">Masuk untuk duduk</Link>}
            </div>
          )}

          {data.running && (
            <nav className="mt-4 grid grid-cols-4 gap-2" aria-label="Aksi meja">
              {[[UtensilsCrossed, 'Pesan', () => nav(`/m/${code}/pesan`)], [ReceiptText, 'Tagihan', () => nav(`/m/${code}/pesan?tab=tagihan`)],
                [BellRing, data.calls.some((x) => x.kind === 'staf') ? 'Dipanggil' : 'Panggil staf', () => act(() => post('/play/call', { code, kind: 'staf' }))],
                [MoreHorizontal, 'Lainnya', () => setSheet({ kind: 'more' })]].map(([Icon, label, fn]) => (
                <button key={label} onClick={fn} className="tile-flat !bg-felt-deep text-tile rounded-2xl py-3 flex flex-col items-center gap-1 text-xs font-semibold"><Icon size={22} aria-hidden /> {label}</button>
              ))}
            </nav>
          )}

          {canRecord && g.rule.key === 'orama108' && (
            <section className="mt-5">
              <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold">Catat kong</h2><span className="text-xs text-tile/70">Langsung dapat poin, siapa pun yang menang</span></div>
              <div className="grid grid-cols-4 gap-2 mt-2">{g.seats.map((s) => <button key={s.seat} disabled={s.empty} onClick={() => setSheet({ kind: 'kong', seat: s.seat })} className="rounded-xl bg-felt-deep py-2 px-1 text-sm font-semibold truncate disabled:opacity-30">{s.name}</button>)}</div>
            </section>
          )}

          {g && (
            <section className="mt-6">
              <h2 className="text-lg font-bold mb-2">Hand <span className="text-tile/60 num">{live.filter((h) => ['menang', 'seri', 'manual'].includes(h.kind)).length}</span></h2>
              {g.hands.length === 0 && <p className="text-sm text-tile/75">Belum ada hand. Tekan <b>Siapa yang menang?</b> setiap ada yang hu.</p>}
              <ul className="space-y-2">{g.hands.slice(0, 30).map((h) => (
                <HandItem key={h.id} h={h} seats={g.seats}
                  onCancel={h.mine && h.id === lastMine?.id && Date.now() - h.at < 10 * 60000 ? () => act(() => post(`/play/hand/${h.id}/cancel`)) : null} />
              ))}</ul>
            </section>
          )}
          {g && g.seats.some((s) => s.guest) && (
            <section className="mt-6 rounded-2xl bg-felt-deep p-4">
              <h2 className="font-bold flex items-center gap-2"><UserPlus size={18} /> Ajak teman jadi member</h2>
              <p className="text-sm text-tile/80 mt-1">Skor tamu tidak masuk peringkat. Daftar dari HP masing-masing lewat QR meja ini, lalu duduk di kursinya.</p>
            </section>
          )}
          <p className="text-center text-xs text-tile/60 mt-8">Skor hanya untuk peringkat, tanpa taruhan.</p>
        </div>
        <aside className="hidden lg:block"><div className="sticky top-4"><MiniBoard /></div></aside>
      </div>

      {canRecord && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-gradient-to-t from-felt via-felt to-transparent pt-6 pb-4" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto max-w-5xl px-4 lg:pr-[364px] flex gap-2">
            {g.rule.manual
              ? <button onClick={() => setSheet({ kind: 'manual' })} className="flex-1 btn btn-gold py-4 text-lg rounded-2xl"><Plus size={22} /> Isi skor ronde</button>
              : <>
                <button onClick={() => setSheet({ kind: 'hand' })} className="flex-1 btn btn-gold py-4 text-lg rounded-2xl"><Plus size={22} /> Siapa yang menang?</button>
                <button onClick={() => act(() => post('/play/hand', { code, kind: 'seri' }))} className="rounded-2xl bg-tile text-ink px-4 leading-tight"><b className="block">Seri</b><span className="text-[11px]">tidak ada yang menang</span></button>
              </>}
          </div>
        </div>
      )}

      {sheet?.kind === 'hand' && <HandSheet game={g} onClose={() => setSheet(null)} onSave={record} />}
      {sheet?.kind === 'kong' && <KongSheet game={g} seat={sheet.seat} onClose={() => setSheet(null)} onSave={record} />}
      {sheet?.kind === 'penalty' && <PenaltySheet game={g} onClose={() => setSheet(null)} onSave={record} />}
      {sheet?.kind === 'manual' && <ManualSheet game={g} onClose={() => setSheet(null)} onSave={record} />}
      {sheet?.kind === 'guest' && <GuestSheet onClose={() => setSheet(null)} onSave={(name) => post('/play/guest', { code, seat: sheet.seat, name }).then(reload)} />}
      {sheet?.kind === 'more' && (
        <Sheet title="Lainnya" onClose={() => setSheet(null)}>
          <ul className="divide-y divide-pos">
            <MoreItem icon={BookOpen} label="Aturan main" onClick={() => nav(`/aturan?r=${g?.ruleset || ''}`)} />
            {canRecord && g.rule.penalty !== false && g.rule.key === 'orama108' && <MoreItem icon={Flag} label="Catat penalti" onClick={() => setSheet({ kind: 'penalty' })} />}
            {canRecord && live.length === 0 && <MoreItem icon={ScanLine} label="Atur dealer pertama dan aturan" onClick={() => setSheet({ kind: 'setup' })} />}
            {seated && <MoreItem icon={UserPlus} label="Pindah atau tinggalkan kursi" onClick={() => act(async () => { await post('/play/leave'); setSheet(null) })} />}
            {canRecord && <MoreItem icon={Flag} label="Selesai main" onClick={() => act(async () => { if (confirm('Selesaikan game ini? Skor disimpan dan kursi dikosongkan.')) { await post('/play/end', { code }); setSheet(null) } })} />}
          </ul>
        </Sheet>
      )}
      {sheet?.kind === 'setup' && <SetupSheet game={g} rules={data.rules} onClose={() => setSheet(null)} onSave={(x) => post('/play/setup', { code, ...x }).then(reload)} />}
    </div>
  )
}

const MoreItem = ({ icon: Icon, label, onClick }) => (
  <li><button onClick={onClick} className="w-full flex items-center gap-3 py-3.5 text-left font-semibold"><span className="size-10 rounded-full bg-pos grid place-items-center"><Icon size={18} /></span><span className="flex-1">{label}</span><ChevronRight size={18} /></button></li>
)

function GuestSheet({ onClose, onSave }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  return (
    <Sheet title="Isi kursi dengan tamu" sub="Tamu tidak punya akun. Skornya tercatat di meja ini saja." onClose={onClose}
      footer={<button disabled={name.trim().length < 2} className="btn btn-main w-full py-3" onClick={async () => { try { await onSave(name); onClose() } catch (e) { setErr(e.message) } }}>Simpan</button>}>
      {err && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold mb-2">{err}</p>}
      <input autoFocus className="field" placeholder="Nama tamu" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} aria-label="Nama tamu" />
    </Sheet>
  )
}
function SetupSheet({ game, rules, onClose, onSave }) {
  const [dealer, setDealer] = useState(game.first_dealer)
  const [rule, setRule] = useState(game.ruleset)
  const [err, setErr] = useState('')
  return (
    <Sheet title="Dealer pertama dan aturan" sub="Hanya bisa diubah sebelum hand pertama." onClose={onClose}
      footer={<button className="btn btn-main w-full py-3" onClick={async () => { try { await onSave({ first_dealer: dealer, ruleset: rule }); onClose() } catch (e) { setErr(e.message) } }}>Simpan</button>}>
      {err && <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold mb-2">{err}</p>}
      <h3 className="font-bold mb-2">Dealer pertama</h3>
      <div className="grid grid-cols-2 gap-2">{game.seats.map((s) => <button key={s.seat} disabled={s.empty} onClick={() => setDealer(s.seat)} className={`rounded-2xl border-2 p-3 text-left disabled:opacity-35 ${dealer === s.seat ? 'border-felt bg-felt/10' : 'border-pos'}`}><b>{s.name}</b><span className="block text-xs">Kursi {s.seat + 1}</span></button>)}</div>
      <h3 className="font-bold mt-4 mb-2">Aturan</h3>
      <div className="grid gap-2">{rules.map((r) => <button key={r.key} onClick={() => setRule(r.key)} className={`rounded-2xl border-2 p-3 text-left ${rule === r.key ? 'border-felt bg-felt/10' : 'border-pos'}`}><b>{r.name}</b><span className="block text-xs">{r.short}</span></button>)}</div>
    </Sheet>
  )
}

function NoTable() {
  return (
    <Felt>
      <Wordmark />
      <div className="tile p-5 mt-6">
        <h2 className="text-2xl font-bold">Scan QR di meja</h2>
        <p className="mt-2">Buka kamera HP, arahkan ke QR atau tempelkan HP ke stiker NFC di meja. Halaman meja langsung terbuka.</p>
      </div>
    </Felt>
  )
}
