// =========================
// ENKRIPSI FILE DI BROWSER (AES-256-GCM)
// Susunan data: 12 byte IV + isi terenkripsi + 16 byte penanda keutuhan. Server menghitung ukuran dengan aturan yang sama.
// WebCrypto hanya ada di https dan localhost; selain itu (tes HP lewat WiFi) dipakai pustaka @noble/ciphers.
// =========================
const vSubtle = globalThis.crypto?.subtle

const fromB64 = (pText) => Uint8Array.from(atob(pText), (c) => c.charCodeAt(0))

async function noble(pKey, pIv) {
  const { gcm } = await import('@noble/ciphers/aes.js')
  return gcm(pKey, pIv)
}

export async function encryptBytes(pBytes, pKeyB64) {
  const bKey = fromB64(pKeyB64)
  const bIv = crypto.getRandomValues(new Uint8Array(12))
  let bBody
  if (vSubtle) {
    const vKey = await vSubtle.importKey('raw', bKey, 'AES-GCM', false, ['encrypt'])
    bBody = new Uint8Array(await vSubtle.encrypt({ name: 'AES-GCM', iv: bIv }, vKey, pBytes))
  } else bBody = (await noble(bKey, bIv)).encrypt(new Uint8Array(pBytes))
  return new Blob([bIv, bBody])
}

export async function decryptBytes(pBytes, pKeyB64) {
  const bAll = new Uint8Array(pBytes)
  const [bIv, bBody] = [bAll.subarray(0, 12), bAll.subarray(12)]
  const bKey = fromB64(pKeyB64)
  if (!vSubtle) return (await noble(bKey, bIv)).decrypt(bBody)
  const vKey = await vSubtle.importKey('raw', bKey, 'AES-GCM', false, ['decrypt'])
  return new Uint8Array(await vSubtle.decrypt({ name: 'AES-GCM', iv: bIv }, vKey, bBody))
}

export async function fetchDecrypted(pUrl, pKeyB64, pMime) {
  const vResponse = await fetch(pUrl, { credentials: 'omit' })
  if (!vResponse.ok) throw new Error(`storage ${vResponse.status}`)
  return new Blob([await decryptBytes(await vResponse.arrayBuffer(), pKeyB64)], { type: pMime })
}
