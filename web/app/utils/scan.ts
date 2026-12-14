/**
 * Kode meja dari isi QR, atau null bila bukan QR meja. Alamat situsnya tidak dipakai:
 * QR yang dicetak dari alamat lain tetap membuka meja di situs ini, dan QR asing tidak pernah dibuka.
 */
export function tableCode(text: string): string | null {
  try {
    return /^\/m\/([a-z0-9-]{1,40})\/?$/i.exec(new URL(text.trim()).pathname)?.[1]?.toLowerCase() ?? null
  }
  catch {
    return null
  }
}
