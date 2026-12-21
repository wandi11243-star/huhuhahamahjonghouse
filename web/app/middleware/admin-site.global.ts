/**
 * Kasir dipisah ke subdomain admin bila server mengirim <meta name="hh-admin"> (ADMIN_URL diisi).
 * Di subdomain admin hanya halaman /pos yang dibuka; di domain utama /pos sudah tidak ada.
 * Server sudah menjawab 404 untuk /pos di domain utama; ini menangani halaman yang dibuka dari cache aplikasi.
 */
export default defineNuxtRouteMiddleware((to) => {
  if (import.meta.server || adminHost() === null) {
    return
  }
  const staffPage = to.path === '/pos' || to.path.startsWith('/pos/')
  if (onAdminSite() && !staffPage) {
    return navigateTo('/pos', { replace: true })
  }
  if (!onAdminSite() && staffPage) {
    return navigateTo('/', { replace: true })
  }
})
