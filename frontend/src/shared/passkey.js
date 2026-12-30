// =========================
// SIDIK JARI / FACE ID / WINDOWS HELLO (WebAuthn). Data sidik jari tidak pernah keluar dari perangkat;
// yang dikirim hanya tanda tangan digital. PIN selalu tetap bisa dipakai.
// =========================
import { apiPost } from './api.service.js'

const sPATH = '/auth/passkey'

function toBytes(pText) {
  const sB64 = pText.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(sB64.padEnd(Math.ceil(sB64.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
}

const toText = (pBuffer) => btoa(String.fromCharCode(...new Uint8Array(pBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export async function bioAvailable() {
  try {
    return Boolean(window.isSecureContext && (await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable()))
  } catch {
    return false
  }
}

const sAgent = navigator.userAgent
const bApple = /iPhone|iPad|iPod/.test(sAgent) || (/Safari\//.test(sAgent) && !/Chrome|CriOS|Edg|Android/.test(sAgent))
export const bioNeedsTap = bApple // Safari hanya mengizinkan setelah tombol ditekan
export const sBioKind = /iPhone|iPad|iPod/.test(sAgent) ? 'Face' : /Windows/.test(sAgent) ? 'Windows' : 'Finger'
export const sBioIcon = { Face: 'face-id', Windows: 'windows', Finger: 'fingerprint' }[sBioKind]
export const bioCancelled = (pErr) => ['NotAllowedError', 'AbortError'].includes(pErr?.name)

const pack = (pCred, pResponse) => ({
  credential: { id: pCred.id, rawId: toText(pCred.rawId), type: pCred.type, clientExtensionResults: {}, authenticatorAttachment: 'platform', response: pResponse },
})

export async function bioRegister(pPin) {
  const vOpt = await apiPost(`${sPATH}/register-options`, { pin: pPin })
  const vCred = await navigator.credentials.create({
    publicKey: { ...vOpt, challenge: toBytes(vOpt.challenge), user: { ...vOpt.user, id: toBytes(vOpt.user.id) }, excludeCredentials: [] },
  })
  const { clientDataJSON, attestationObject } = vCred.response
  await apiPost(`${sPATH}/register`, pack(vCred, { clientDataJSON: toText(clientDataJSON), attestationObject: toText(attestationObject) }))
}

export const bioRemove = () => apiPost(`${sPATH}/remove`)

// Hasilnya sama seperti membuka dengan PIN
export async function bioUnlock() {
  const vOpt = await apiPost(`${sPATH}/unlock-options`)
  const vCred = await navigator.credentials.get({
    publicKey: { ...vOpt, challenge: toBytes(vOpt.challenge), allowCredentials: vOpt.allowCredentials.map((v) => ({ type: v.type, id: toBytes(v.id), transports: ['internal'] })) },
  })
  const { clientDataJSON, authenticatorData, signature } = vCred.response
  return apiPost(`${sPATH}/unlock`, pack(vCred, { clientDataJSON: toText(clientDataJSON), authenticatorData: toText(authenticatorData), signature: toText(signature) }))
}
