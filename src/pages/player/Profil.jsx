import { Link, useParams } from 'react-router-dom'
import { usePoll } from '../../lib/hooks.js'
import { Felt, PlayerCard, Wordmark } from './ui.jsx'

export default function Profil() {
  const { nick } = useParams()
  const { data, error } = usePoll(`/public/player/${encodeURIComponent(nick)}`, 15000)
  return (
    <Felt>
      <Wordmark size="text-2xl" />
      {error && <p className="tile p-4 mt-5">Pemain ini tidak ditemukan.</p>}
      {data && <div className="mt-3"><PlayerCard card={data} /></div>}
      <Link to="/ranking" className="block mt-6 text-center underline text-sm">Lihat ranking</Link>
    </Felt>
  )
}
