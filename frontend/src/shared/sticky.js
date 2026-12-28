// =========================
// INGATAN TAMPILAN selama aplikasi terbuka (sessionStorage): tab, folder terakhir, filter, urutan, jumlah baris, gulir.
// Dihapus saat keluar atau sesi habis. Isian form tidak pernah ikut diingat.
// =========================
import { useCallback, useEffect, useRef, useState } from 'react'

const sPREFIX = 'simpanaa.ui:'

export function readSticky(pKey, pDefault = null) {
  try {
    const s = window.sessionStorage.getItem(sPREFIX + pKey)
    return s === null ? pDefault : JSON.parse(s)
  } catch {
    return pDefault
  }
}

export function writeSticky(pKey, pValue) {
  try {
    if (pValue === null || pValue === undefined) window.sessionStorage.removeItem(sPREFIX + pKey)
    else window.sessionStorage.setItem(sPREFIX + pKey, JSON.stringify(pValue))
  } catch {
    /* penyimpanan browser tidak tersedia: berlaku sampai halaman berpindah */
  }
}

export function clearSticky() {
  try {
    Object.keys(window.sessionStorage).filter((s) => s.startsWith(sPREFIX)).forEach((s) => window.sessionStorage.removeItem(s))
  } catch {
    /* abaikan */
  }
}

// Seperti useState. pKey boleh berubah (mis. pindah folder): nilainya diganti dengan ingatan kunci yang baru.
export function useSticky(pKey, pDefault) {
  const vDefault = useRef(pDefault)
  const [vState, setState] = useState(() => ({ sKey: pKey, v: readSticky(pKey, pDefault) }))
  let vNow = vState
  if (vState.sKey !== pKey) {
    vNow = { sKey: pKey, v: readSticky(pKey, vDefault.current) }
    setState(vNow)
  }
  const set = useCallback((pNext) => setState((o) => {
    const vOld = o.sKey === pKey ? o.v : readSticky(pKey, vDefault.current)
    return { sKey: pKey, v: typeof pNext === 'function' ? pNext(vOld) : pNext, bSave: true }
  }), [pKey])
  useEffect(() => {
    if (vState.bSave) writeSticky(vState.sKey, vState.v)
  }, [vState])
  return [vNow.v, set]
}
