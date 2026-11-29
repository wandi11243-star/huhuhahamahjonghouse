// Pengganti server/crypto.js khusus file demo. Bukan untuk produksi: PIN tidak di-hash.
export const hashPin = async (pin) => 'demo.' + pin
export const checkPin = async (pin, stored) => stored === 'demo.' + pin
export const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
export const sha256 = async (s) => s
