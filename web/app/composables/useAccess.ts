import { levelOf } from '~/utils/access'

/** Izin menu staf yang sedang masuk. can('harga', 2) berarti boleh mengelola Harga. */
export function useAccess() {
  const { staff } = useSession()
  const level = (area: string): number => (staff.value ? levelOf(staff.value.role, staff.value.perms, area) : 0)
  const can = (area: string, need = 1): boolean => level(area) >= need
  /**
   * Untuk tombol yang aslinya khusus pemilik: pemilik, atau peran yang diberi izin menu itu oleh pemilik.
   * Peran bawaan yang menunya tidak diubah tetap tidak, sama dengan Access::ownerLevel di server.
   */
  const ownerCan = (area: string, need = 2): boolean => !!staff.value && (staff.value.role === 'owner' || (staff.value.perms?.[area] ?? 0) >= need)

  return { level, can, ownerCan }
}
