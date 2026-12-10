/**
 * Halaman pemain yang butuh akun member.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const { member, memberLoaded, loadMember } = useSession()
  if (!memberLoaded.value) {
    await loadMember()
  }
  if (!member.value) {
    return navigateTo({ path: '/masuk', query: { next: to.fullPath } })
  }
})
