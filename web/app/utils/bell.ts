// Bunyi bel untuk kasir saat tamu menekan Panggil: "ding-dong" dua kali, keras dan berdengung sekitar 3 detik.
// Dibuat dengan Web Audio, tanpa file suara. Browser baru mengizinkan suara setelah layar pernah disentuh,
// jadi unlockBell() dipasang di sentuhan pertama.

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) {
    return null
  }
  ctx ??= new AudioContext()
  return ctx
}

export function unlockBell(): void {
  const a = audio()
  if (a && a.state === 'suspended') {
    void a.resume()
  }
}

/** Satu pukulan bel: nada dasar dan beberapa nada atas yang meredup pelan. */
function strike(a: AudioContext, at: number, freq: number, volume: number): void {
  const out = a.createGain()
  out.gain.setValueAtTime(0.0001, at)
  out.gain.exponentialRampToValueAtTime(volume, at + 0.01)
  out.gain.exponentialRampToValueAtTime(0.0001, at + 1.6)
  out.connect(a.destination)
  for (const [ratio, level] of [[1, 1], [2, 0.5], [2.76, 0.35], [5.4, 0.15]] as const) {
    const o = a.createOscillator()
    const g = a.createGain()
    o.type = 'sine'
    o.frequency.value = freq * ratio
    g.gain.value = level
    o.connect(g)
    g.connect(out)
    o.start(at)
    o.stop(at + 1.7)
  }
}

/** Ding-dong dua kali (sekitar 3 detik). */
export function ringBell(volume = 0.5): void {
  try {
    const a = audio()
    if (!a) {
      return
    }
    unlockBell()
    const t = a.currentTime + 0.05
    for (const [offset, freq] of [[0, 880], [0.45, 698], [1.4, 880], [1.85, 698]] as const) {
      strike(a, t + offset, freq, volume)
    }
  }
  catch { /* browser tanpa audio */ }
}
