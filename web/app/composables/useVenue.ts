import { computed, ref } from 'vue'
import defaultLogo from '~/assets/logo.webp'
import { useApi } from '~/composables/useApi'

interface Venue { name: string, logo: string, tagline?: string, tile_photo?: boolean }

let loading: Promise<void> | null = null
/** Satu salinan untuk seluruh aplikasi (SPA, tanpa SSR, jadi tidak perlu useState). */
const venue = ref<Venue | null>(null)

/**
 * Nama dan logo venue untuk layar masuk dan menu samping. Logo dari Pengaturan (data URI) bila ada,
 * selain itu logo bawaan Huhu Haha. Dimuat sekali per kunjungan.
 */
export function useVenue() {
  const { get } = useApi()

  if (typeof window !== 'undefined' && !venue.value && !loading) {
    loading = get<Venue>('/public/venue')
      .then((v) => {
        venue.value = v
      })
      .catch(() => {
        loading = null
      })
  }

  return {
    logo: computed(() => venue.value?.logo || defaultLogo),
    name: computed(() => venue.value?.name || 'Huhuhaha Mahjong House'),
    /** Baca ubin dari foto sudah dinyalakan pemilik. */
    tilePhoto: computed(() => !!venue.value?.tile_photo),
  }
}
