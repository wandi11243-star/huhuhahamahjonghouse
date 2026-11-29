import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Crown, Flag, Pencil, Play, Plus, ScrollText, Trash2, UserPlus } from 'lucide-react'
import { RULESETS } from '../../../shared/mahjong.js'
import { post, jam, tanggal } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import HandSheet, { KongSheet, ManualSheet, PenaltySheet } from '../../components/HandSheet.jsx'
import { TileAvatar } from '../player/ui.jsx'
import { Empty, Err, Field, MemberPicker, Modal, Panel, Pill, Tabs, Title, useAct } from './kit.jsx'

const fmt = (n) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
const WIND = ['Timur', 'Selatan', 'Barat', 'Utara']
const KIND = { menang: 'Menang', seri: 'Seri', kong: 'Kong', penalti: 'Penalti', manual: 'Manual' }

export default function Game(props) {
  const { id } = useParams()
  return id ? <Detail id={id} {...props} /> : <List {...props} />
}

function List() {
  const nav = useNavigate()
  const [tab, setTab] = useState('main')
  const { data: games, reload } = usePoll(tab === 'main' ? '/pos/games?status=main' : tab === 'hari' ? '/pos/games' : null, 8000)
  const { data: chk, reload: reloadChk } = usePoll('/pos/checks/game', 15000)
  const { data: tb } = usePoll('/pos/tables', 15000)
  const [err, act] = useAct()
  const noGame = (tb?.tables || []).filter((t) => t.session_id && !t.game)
  return (
    <>
      <Title sub="Skor hanya untuk peringkat. Tidak terhubung ke uang, deposit, atau poin belanja.">Game & skor</Title>
      <Err>{err}</Err>
      <Tabs value={tab} onChange={setTab} items={[['main', 'Sedang main'], ['hari', 'Riwayat'], ['tunda', `Perlu disetujui${chk?.pending.length ? ` (${chk.pending.length})` : ''}`]]} />
      {tab === 'tunda' ? (
        <div className="space-y-2">
          {!chk?.pending.length && <Empty>Tidak ada hand besar yang menunggu.</Empty>}
          {chk?.pending.map((h) => (
            <div key={h.id} className="bg-white rounded-2xl p-4 flex flex-wrap gap-3 items-center">
              <b className="font-display text-4xl num text-felt">{h.faan}</b>
              <div className="flex-1 min-w-48"><p className="font-bold">{h.winner_name} di {h.table_name}, hand #{h.no}</p><p className="text-sm text-ink/70">{h.lines.join(', ')}</p><p className="text-xs text-ink/60">Dicatat {h.recorder || 'staf'} {jam(h.at)}</p></div>
              <Link to={`/pos/game/${h.game_id}`} className="btn btn-soft py-1.5">Lihat game</Link>
              <button className="btn btn-main py-1.5" onClick={() => act(async () => { await post(`/pos/hands/${h.id}/approve`); reloadChk() })}><Check size={15} /> Setujui</button>
              <button className="btn btn-soft py-1.5" onClick={() => act(async () => { await post(`/pos/hands/${h.id}/void`, { reason: 'Ditolak saat dicek' }); reloadChk() })}>Tolak</button>
            </div>))}
          <p className="text-xs text-ink/60">Hand dengan poin sangat tinggi yang dicatat pemain dari HP ditahan dulu supaya peringkat tidak bisa diakali. Cek ubinnya di meja, lalu setujui.</p>
        </div>
      ) : (
        <>
          {tab === 'main' && noGame.length > 0 && (
            <section className="mb-4 rounded-2xl bg-white p-3 flex flex-wrap gap-2 items-center">
              <span className="text-sm font-semibold">Meja jalan tanpa skor:</span>
              {noGame.map((t) => <button key={t.id} className="btn btn-soft py-1.5" onClick={() => act(async () => { const g = await post(`/pos/tables/${t.id}/game`); nav(`/pos/game/${g.id}`) })}><Play size={14} /> {t.name}</button>)}
            </section>
          )}
          {games && !games.length && <Empty>{tab === 'main' ? 'Belum ada game berjalan. Pemain bisa mulai dengan scan QR di meja, atau staf membuat dari meja yang sedang jalan.' : 'Belum ada game.'}</Empty>}
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{games?.map((g) => (
            <Link key={g.id} to={`/pos/game/${g.id}`} className={`rounded-2xl p-4 ${g.status === 'main' ? 'bg-felt text-tile' : 'bg-white'}`}>
              <div className="flex justify-between items-start"><h2 className="text-2xl font-extrabold">{g.table_name || 'Tanpa meja'}</h2><Pill tone={g.status === 'main' ? 'gold' : 'soft'}>{g.status === 'main' ? 'Main' : 'Selesai'}</Pill></div>
              <p className="text-sm opacity-80">{RULESETS[g.ruleset]?.name}, {g.hands} hand, mulai {tanggal(g.started_at)} {jam(g.started_at)}{g.event_id ? ', acara' : ''}</p>
              <p className="text-sm mt-2 truncate">{g.players.join(', ') || 'Belum ada pemain'}</p>
            </Link>))}</div>
        </>
      )}
      <p className="text-sm mt-6"><button className="underline" onClick={reload}>Muat ulang</button></p>
    </>
  )
}

function Detail({ id, me }) {
  const nav = useNavigate()
  const { data: g, setData, reload } = usePoll(`/pos/games/${id}`, 6000)
  const [sheet, setSheet] = useState(null)
  const [seatEdit, setSeatEdit] = useState(null)
  const [err, act] = useAct()
  const [showLog, setShowLog] = useState(false)
  if (!g) return null
  const live = g.status === 'main'
  const set = (d) => { if (d?.seats) setData(d); else reload() }
  const record = (input) => post(`/pos/games/${g.id}/hand`, input).then(set)
  const edit = (hid) => (input) => post(`/pos/hands/${hid}/edit`, input).then(set)
  const noHands = !g.hands.some((h) => h.status !== 'batal')
  const counted = g.hands.filter((h) => h.status !== 'batal' && ['menang', 'seri', 'manual'].includes(h.kind)).length
  return (
    <>
      <Title right={<>
        <button className="btn btn-soft" onClick={() => nav('/pos/game')}><ArrowLeft size={16} /> Semua game</button>
        {live && <button className="btn btn-red" onClick={() => act(async () => { if (confirmEnd()) { await post(`/pos/games/${g.id}/end`); reload() } })}><Flag size={16} /> Selesaikan game</button>}
      </>} sub={<span className="flex flex-wrap gap-1.5"><Pill tone="felt">{g.rule.name}</Pill><Pill>{live ? `Ronde ${g.position.wind_name}, hand ${g.position.no}` : 'Selesai'}</Pill><Pill>{counted} hand tercatat</Pill>{g.event_id && <Link to={`/pos/acara/${g.event_id}`}><Pill tone="gold">Acara, ronde {g.event_round}</Pill></Link>}</span>}>
        {g.table?.name || 'Game'} #{g.id}
      </Title>
      <Err>{err}</Err>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div className="space-y-4">
          <section className="grid grid-cols-2 gap-3">
            {g.seats.map((s) => (
              <div key={s.seat} className={`rounded-2xl p-4 ${s.dealer && live ? 'bg-felt text-tile' : 'bg-white'}`}>
                <div className="flex items-center gap-3">
                  {s.empty ? <span className="size-10 rounded-lg border-2 border-dashed border-current opacity-40" /> : <TileAvatar id={s.avatar || 'haku'} size={36} />}
                  <div className="flex-1 min-w-0"><p className="font-bold truncate">{s.name}{s.guest && <span className="text-xs font-normal opacity-70"> tamu</span>}</p>
                    <p className="text-xs opacity-75">Kursi {s.seat + 1}, angin {WIND[s.wind]}{s.dealer && live ? ', dealer' : ''}</p></div>
                  {s.dealer && live && <Crown size={18} className="text-gold" aria-label="Dealer" />}
                </div>
                <p className="font-display text-4xl font-extrabold num mt-2">{fmt(s.total)}</p>
                {live && <button className="text-xs underline mt-1" onClick={() => setSeatEdit(s)}>{s.empty ? 'Isi kursi' : 'Ganti pemain'}</button>}
              </div>
            ))}
          </section>
          {live && (
            <section className="bg-white rounded-2xl p-4">
              <h2 className="font-bold text-lg mb-2">Catat oleh staf</h2>
              <div className="flex flex-wrap gap-2">
                {!g.rule.manual && <button className="btn btn-main" onClick={() => setSheet({ kind: 'hand' })}><Plus size={16} /> Ada yang menang</button>}
                {!g.rule.manual && <button className="btn btn-soft" onClick={() => act(() => record({ kind: 'seri' }))}>Seri</button>}
                {!g.rule.manual && <select aria-label="Catat kong" className="field !w-auto !py-2" value="" onChange={(e) => setSheet({ kind: 'kong', seat: +e.target.value })}>
                  <option value="">Catat kong...</option>{g.seats.filter((s) => !s.empty).map((s) => <option key={s.seat} value={s.seat}>{s.name}</option>)}</select>}
                {!g.rule.manual && <button className="btn btn-soft" onClick={() => setSheet({ kind: 'penalty' })}>Penalti</button>}
                {g.rule.manual && <button className="btn btn-main" onClick={() => setSheet({ kind: 'manual' })}><Plus size={16} /> Catat ronde</button>}
              </div>
              {noHands && <Setup g={g} onDone={set} />}
            </section>
          )}
          <Panel title="Hand">
            {!g.hands.length && <p className="text-sm text-ink/60">Belum ada hand.</p>}
            <ul className="divide-y divide-pos">{g.hands.map((h) => (
              <li key={h.id} className={`py-2.5 ${h.status === 'batal' ? 'opacity-45 line-through' : ''}`}>
                <div className="flex items-start gap-3">
                  <span className="num font-bold w-8 text-ink/60">#{h.no}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">{h.title} {h.status === 'tunda' && <Pill tone="gold">menunggu</Pill>} {h.edited_at && <Pill>diperbaiki</Pill>}</p>
                    {h.lines.length > 0 && <p className="text-xs text-ink/70">{h.lines.map((l) => `${l.name} ${l.points}`).join(', ')}{h.faan ? ` = ${h.faan} poin` : ''}</p>}
                    <p className="text-xs text-ink/60 num">{h.scores.map((v, i) => `${g.seats[i].name.split(' ')[0]} ${fmt(v)}`).join(' · ')}, {jam(h.at)} oleh {h.by || '-'}</p>
                  </div>
                  {h.status !== 'batal' && <div className="flex gap-1">
                    {h.status === 'tunda' && <button aria-label="Setujui" className="btn btn-main !p-1.5" onClick={() => act(async () => { await post(`/pos/hands/${h.id}/approve`); reload() })}><Check size={15} /></button>}
                    {h.kind === 'menang' && <button aria-label="Perbaiki" className="btn btn-soft !p-1.5" onClick={() => setSheet({ kind: 'hand', edit: h.id })}><Pencil size={15} /></button>}
                    <button aria-label="Batalkan hand" className="btn btn-soft !p-1.5 text-red-dot" onClick={() => act(async () => { const reason = prompt('Alasan membatalkan hand ini?'); if (reason !== null) set(await post(`/pos/hands/${h.id}/void`, { reason })) })}><Trash2 size={15} /></button>
                  </div>}
                </div>
              </li>))}</ul>
          </Panel>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-20">
          {g.table?.code && <Panel title="Layar pemain"><p className="text-sm">Pemain mencatat sendiri lewat QR meja. Staf bisa membantu dari sini.</p><a className="btn btn-soft w-full mt-2" target="_blank" rel="noreferrer" href={location.href.includes('#') ? `#/m/${g.table.code}` : `/m/${g.table.code}`}>Buka halaman meja</a></Panel>}
          <Panel title="Riwayat perubahan" right={<button className="text-sm underline" onClick={() => setShowLog(!showLog)}><ScrollText size={14} className="inline" /> {showLog ? 'Tutup' : 'Lihat'}</button>}>
            {showLog ? <ul className="text-xs space-y-1 max-h-96 overflow-y-auto">{g.log.map((l) => <li key={l.id}><span className="num text-ink/60">{jam(l.at)}</span> {l.text} <span className="text-ink/60">{l.staff_name || l.nickname || ''}</span></li>)}</ul>
              : <p className="text-sm text-ink/60">{g.log.length} catatan. Semua perubahan skor tercatat dan tidak bisa dihapus.</p>}
          </Panel>
        </aside>
      </div>
      {sheet?.kind === 'hand' && <HandSheet game={g} onClose={() => setSheet(null)} onSave={sheet.edit ? edit(sheet.edit) : record} />}
      {sheet?.kind === 'kong' && <KongSheet game={g} seat={sheet.seat} onClose={() => setSheet(null)} onSave={record} />}
      {sheet?.kind === 'penalty' && <PenaltySheet game={g} onClose={() => setSheet(null)} onSave={record} />}
      {sheet?.kind === 'manual' && <ManualSheet game={g} onClose={() => setSheet(null)} onSave={record} />}
      {seatEdit && <SeatModal g={g} s={seatEdit} onClose={() => setSeatEdit(null)} onDone={(d) => { setSeatEdit(null); set(d) }} />}
    </>
  )
}
const confirmEnd = () => window.confirm('Selesaikan game ini? Skor dikunci dan poin datang serta jam main member diberikan.')

function Setup({ g, onDone }) {
  const [err, act] = useAct()
  return (
    <div className="mt-4 border-t border-pos pt-3 grid sm:grid-cols-2 gap-3">
      <Err>{err}</Err>
      <Field label="Dealer pertama"><select className="field" value={g.first_dealer} onChange={(e) => act(async () => onDone(await post(`/pos/games/${g.id}/setup`, { first_dealer: +e.target.value })))}>
        {g.seats.map((s) => <option key={s.seat} value={s.seat}>{s.name}</option>)}</select></Field>
      <Field label="Aturan"><select className="field" value={g.ruleset} onChange={(e) => act(async () => onDone(await post(`/pos/games/${g.id}/setup`, { ruleset: e.target.value })))}>
        {Object.values(RULESETS).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></Field>
    </div>
  )
}

function SeatModal({ g, s, onClose, onDone }) {
  const [pick, setPick] = useState(false)
  const [guest, setGuest] = useState('')
  const [err, act] = useAct()
  const go = (body) => act(async () => onDone(await post(`/pos/games/${g.id}/seat`, { seat: s.seat, ...body })))
  return (
    <Modal title={`Kursi ${s.seat + 1}`} onClose={onClose}>
      <Err>{err}</Err>
      <div className="space-y-3">
        <button className="btn btn-main w-full" onClick={() => setPick(true)}><UserPlus size={16} /> Pilih member</button>
        <div className="flex gap-2"><input aria-label="Nama tamu" className="field" placeholder="Atau nama tamu tanpa akun" value={guest} onChange={(e) => setGuest(e.target.value)} />
          <button disabled={guest.trim().length < 2} className="btn btn-soft" onClick={() => go({ guest_name: guest.trim() })}>Isi</button></div>
        {!s.empty && <button className="btn btn-soft w-full" onClick={() => go({})}>Kosongkan kursi</button>}
        <p className="text-xs text-ink/60">Tamu tanpa akun tetap tercatat skornya di game ini, tapi tidak masuk peringkat.</p>
      </div>
      {pick && <MemberPicker onClose={() => setPick(false)} onPick={(m) => { setPick(false); go({ member_id: m.id }) }} />}
    </Modal>
  )
}
