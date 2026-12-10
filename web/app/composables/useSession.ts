import type { MemberMe, StaffMe, StaffStatus } from '~/types/api'

/**
 * Sesi staf dan sesi member. Dua guard terpisah di server, jadi dua keadaan terpisah di sini.
 */
export function useSession() {
  const { get, post } = useApi()
  const staffStatus = useState<StaffStatus | null>('staff-status', () => null)
  const member = useState<MemberMe | null>('member-me', () => null)
  const memberLoaded = useState('member-loaded', () => false)

  const staff = computed<StaffMe | null>(() => staffStatus.value?.me ?? null)

  async function loadStaff(): Promise<StaffStatus> {
    try {
      staffStatus.value = await get<StaffStatus>('/staff/status')
    }
    catch {
      staffStatus.value = { needs_setup: false, me: null, names: [], today: '', venue: null, cutoff: null }
    }
    return staffStatus.value
  }

  async function staffLogin(id: number, pin: string): Promise<void> {
    await post('/staff/login', { id, pin })
    await loadStaff()
  }

  async function staffSetup(body: { name: string, pin: string, phone?: string, setup_key?: string }): Promise<void> {
    await post('/staff/setup', body)
    await loadStaff()
  }

  async function staffLogout(): Promise<void> {
    await post('/staff/logout')
    await loadStaff()
  }

  async function loadMember(): Promise<MemberMe | null> {
    try {
      member.value = await get<MemberMe>('/member/me')
    }
    catch {
      member.value = null
    }
    memberLoaded.value = true
    return member.value
  }

  async function memberLogin(phone: string, pin: string): Promise<void> {
    await post('/member/login', { phone, pin })
    await loadMember()
  }

  async function memberRegister(body: { name: string, nickname: string, phone: string, pin: string, agreed: boolean }): Promise<void> {
    await post('/member/register', body)
    await loadMember()
  }

  async function memberLogout(): Promise<void> {
    await post('/member/logout')
    member.value = null
  }

  return { staffStatus, staff, loadStaff, staffLogin, staffSetup, staffLogout, member, memberLoaded, loadMember, memberLogin, memberRegister, memberLogout }
}
