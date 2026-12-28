/** Foto profil member: kolom avatar berisi nama ubin ("chun") atau kode foto ("f-..."), lihat App\Support\MemberPhoto. */
export const isPhoto = (avatar?: string | null): boolean => /^f-[a-z0-9]{14}$/.test(avatar ?? '')
export const photoUrl = (avatar: string): string => `/api/v1/public/photo/${avatar}.jpg`

export interface Crop { zoom: number, x: number, y: number }

/** Skala terkecil supaya gambar menutup kotak potong berukuran box. */
export const coverScale = (w: number, h: number, box: number): number => box / Math.min(w, h)

/** Geseran dibatasi supaya kotak potong selalu terisi gambar. x dan y dihitung dari tengah, dalam piksel layar. */
export function clampCrop(c: Crop, w: number, h: number, box: number): Crop {
  const zoom = Math.min(4, Math.max(1, c.zoom))
  const s = coverScale(w, h, box) * zoom
  const mx = Math.max(0, (w * s - box) / 2)
  const my = Math.max(0, (h * s - box) / 2)
  return { zoom, x: Math.min(mx, Math.max(-mx, c.x)), y: Math.min(my, Math.max(-my, c.y)) }
}

/** Bagian gambar asli yang masuk kotak potong. */
export function cropRect(c: Crop, w: number, h: number, box: number): { x: number, y: number, side: number } {
  const s = coverScale(w, h, box) * c.zoom
  const side = box / s
  return { x: w / 2 - side / 2 - c.x / s, y: h / 2 - side / 2 - c.y / s, side }
}

/** Foto dari kamera diperkecil dulu di HP, supaya cepat terkirim. Hasilnya JPEG dalam bentuk data URI. */
export async function shrinkPhoto(file: File, side: number): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const im = new Image()
    im.src = url
    await im.decode()
    const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(im.naturalWidth * k)
    c.height = Math.round(im.naturalHeight * k)
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height)
    // Foto yang sangat ramai dipadatkan lagi supaya tidak ditolak server karena terlalu besar.
    const out = c.toDataURL('image/jpeg', 0.85)
    return out.length > 2_500_000 ? c.toDataURL('image/jpeg', 0.6) : out
  }
  catch {
    throw new Error('Foto ini tidak bisa dibuka. Coba foto lagi.')
  }
  finally {
    URL.revokeObjectURL(url)
  }
}
