// =========================
// API CLIENT
// Semua request ke "/api/..." (alamat yang sama dengan frontend).
// - Laptop : diteruskan Vite ke backend lokal (vite.config.js)
// - Vercel : diteruskan ke backend lewat rewrite
// Cookie sesi (httpOnly) ikut terkirim otomatis.
// =========================
export class ApiError extends Error {
  constructor(pMessage, pHttp, pData) {
    super(pMessage)
    this.nHttp = pHttp
    this.aData = pData
    this.sCode = pData?.Code ?? (pHttp ? '' : 'OFFLINE')
  }
}

const vState = { sLang: 'ID', fnUnauthorized: null, dLastOk: 0 }

export function setApiLang(pLang) {
  vState.sLang = pLang
}

export function onUnauthorized(pHandler) {
  vState.fnUnauthorized = pHandler
}

export function lastApiAt() {
  return vState.dLastOk
}

export async function apiFetch(pPath, { sMethod = 'GET', vBody } = {}) {
  const vHeaders = { 'X-MYV-Client': 'web', 'X-MYV-Lang': vState.sLang }
  if (vBody !== undefined) vHeaders['Content-Type'] = 'application/json'

  let vResponse
  let vJson
  try {
    vResponse = await fetch(`/api${pPath}`, {
      method: sMethod,
      headers: vHeaders,
      body: vBody !== undefined ? JSON.stringify(vBody) : undefined,
      credentials: 'same-origin',
    })
    vJson = await vResponse.json()
  } catch {
    const sOffline = vState.sLang === 'EN' ? 'Cannot reach the server. Check your connection.' : 'Server tidak bisa dihubungi. Periksa koneksi internetnya.'
    throw new ApiError(sOffline, 0, null)
  }

  if (!vResponse.ok || vJson?.Status !== 1) {
    const vError = new ApiError(vJson?.Message || 'Request failed', vResponse.status, vJson?.Data ?? null)
    if (vError.sCode === 'NOT_SIGNED_IN') vState.fnUnauthorized?.()
    throw vError
  }
  vState.dLastOk = Date.now()
  return vJson.Data
}

export const apiPost = (pPath, pBody = {}) => apiFetch(pPath, { sMethod: 'POST', vBody: pBody })
export const apiPut = (pPath, pBody = {}) => apiFetch(pPath, { sMethod: 'PUT', vBody: pBody })
