const enc = new TextEncoder()
const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const ITER = 100000 // batas maksimum PBKDF2 di Cloudflare Workers

async function derive(pin, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256)
  return new Uint8Array(bits)
}
export async function hashPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `${b64(salt)}.${b64(await derive(pin, salt))}`
}
export async function checkPin(pin, stored) {
  const [s, h] = stored.split('.')
  const got = await derive(pin, unb64(s))
  const want = unb64(h)
  if (got.length !== want.length) return false
  let diff = 0
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i]
  return diff === 0
}
export function newToken() { return b64(crypto.getRandomValues(new Uint8Array(32))) }
export async function sha256(s) { return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))) }

