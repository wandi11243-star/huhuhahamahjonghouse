export interface Reservation {
  id: number
  name: string
  phone: string | null
  nickname: string | null
  member_id: number | null
  table_id: number | null
  table_name: string | null
  start_at: string
  duration_min: number
  pax: number
  note: string
  status: 'aktif' | 'datang' | 'batal' | 'tidak_datang'
  dp_status: 'tidak' | 'dibayar' | 'dipakai' | 'hangus' | 'dikembalikan'
  dp_amount: number
}
