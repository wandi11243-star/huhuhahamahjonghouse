import { levelOf } from '~/utils/access'

/** Izin menu staf yang sedang masuk. can('harga', 2) berarti boleh mengelola Harga. */
export function useAccess() {
  const { staff } = useSession()
  const level = (area: string): number => (staff.value ? levelOf(staff.value.role, staff.value.perms, area) : 0)
  const can = (area: string, need = 1): boolean => level(area) >= need
  /**
   * Untuk tombol yang dulunya khusus pemilik: pemilik, atau peran buatan yang diberi izin menu itu.
   * Peran bawaan kasir dan lantai tetap tidak, sama dengan batas di server.
   */
  const ownerCan = (area: string, need = 2): boolean => !!staff.value && (staff.value.role === 'owner' || (!!staff.value.perms && level(area) >= need))

  return { level, can, ownerCan }
}
