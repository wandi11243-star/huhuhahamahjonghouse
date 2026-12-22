/** Bentuk data dari API v1 yang dipakai banyak layar. Bentuk lengkap per layar didefinisikan di layarnya. */

export type StaffRole = 'owner' | 'kasir' | 'floor'

export interface StaffMe {
  id: number
  name: string
  role: StaffRole
  supervisor: boolean
  /** Izin per menu (0 tidak bisa, 1 lihat, 2 kelola). Peran bawaan: hanya menu yang diubah pemilik. null: tanpa perubahan. */
  perms?: Record<string, number> | null
  /** Nama peran buatan, bila ada. */
  role_name?: string | null
}

export interface StaffStatus {
  needs_setup: boolean
  setup_key_required?: boolean
  me: StaffMe | null
  today: string
  venue: string | null
  cutoff: number | string | null
  tabs?: string
  /** Fitur yang sedang ditahan pemilik, dipisah koma. */
  features_off?: string
}

export interface MemberMe {
  id: number
  name: string
  nickname: string
  phone: string
  avatar: string
  member_code: string
  created_at: string
}

export interface Badges {
  calls: number
  pending: number
  late: number
  hands: number
  queue: number
  alarm: number
  shift: { id: number, opened_at: string } | null
}
