import type { StaffRole } from '~/types/api'

/**
 * Halaman kasir: wajib masuk sebagai staf. Halaman bisa membatasi peran lewat definePageMeta({ roles: [...] }).
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const { staffStatus, staff, loadStaff } = useSession()
  if (!staffStatus.value) {
    await loadStaff()
  }
  if (!staff.value) {
    return navigateTo({ path: '/pos/masuk', query: { next: to.fullPath } })
  }
  const roles = to.meta.roles as StaffRole[] | undefined
  if (roles && !roles.includes(staff.value.role)) {
    return navigateTo('/pos')
  }
  // Menu yang tidak diizinkan untuk peran ini tidak bisa dibuka lewat alamatnya.
  const area = areaOf(to.path)
  if (area && levelOf(staff.value.role, staff.value.perms, area) === 0) {
    return navigateTo('/pos')
  }
  // Fitur yang sedang ditahan pemilik tidak bisa dibuka lewat alamatnya.
  if (heldPath(to.path, featureList(staffStatus.value?.features_off))) {
    return navigateTo('/pos')
  }
})
