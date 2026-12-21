/**
 * Kasir bisa dipisah ke subdomain admin (server mengirim <meta name="hh-admin" content="https://admin.domain">).
 * Halaman pemain selalu di domain utama, jadi tautan untuk pemain (QR meja, kartu member) memakai publicOrigin().
 */
export function adminHost(): string | null {
  const url = document.querySelector<HTMLMetaElement>('meta[name="hh-admin"]')?.content
  if (!url) {
    // Halaman lama dari cache aplikasi belum membawa meta. Alamat yang diawali "admin." tetap dianggap kasir.
    return window.location.hostname.startsWith('admin.') ? window.location.host : null
  }
  try {
    return new URL(url).host
  }
  catch {
    return null
  }
}

export function onAdminSite(): boolean {
  const host = adminHost()
  return host !== null && window.location.host === host
}

/** Alamat domain utama (halaman pemain), juga saat sedang dibuka dari subdomain admin. */
export function publicOrigin(): string {
  const { protocol, host, origin } = window.location
  return onAdminSite() ? `${protocol}//${host.replace(/^admin\./, '')}` : origin
}
