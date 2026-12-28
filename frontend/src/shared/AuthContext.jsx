// =========================
// STATUS MASUK + KUNCI OTOMATIS 5 MENIT
// State: ACTIVE (terbuka) | LOCKED (perlu PIN) | OUT (perlu password) | ERROR (server tidak terjangkau)
// =========================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch, apiPost, lastApiAt, onUnauthorized } from './api.service.js'
import { usePrefs } from './PrefsContext.jsx'
import { clearSticky } from './sticky.js'
import { readLocal, writeLocal } from './storage.js'

const nIDLE_LOCK_MS = 5 * 60 * 1000
const nIDLE_WARN_MS = nIDLE_LOCK_MS - 30 * 1000
const nKEEPALIVE_MS = 60 * 1000
const sKEY_ACTIVE = 'MYV_ACTIVE_AT' // dibagi antar-tab, agar tab yang diam tidak mengunci tab yang dipakai

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const { applyPrefs } = usePrefs()
  const [vAuth, setAuth] = useState(null) // null = sedang dicek
  const [bAskTrust, setAskTrust] = useState(false)
  const [bIdle, setIdle] = useState(false)
  const [nWarn, setWarn] = useState(0)
  const dMarked = useRef(0)

  const markActive = useCallback((pForce) => {
    const dNow = Date.now()
    if (pForce !== true && dNow - dMarked.current < 1000) return
    dMarked.current = dNow
    writeLocal(sKEY_ACTIVE, String(dNow))
  }, [])

  const apply = useCallback(
    (pData) => {
      if (pData.State === 'ACTIVE') {
        applyPrefs({ theme: pData.User.Theme, lang: pData.User.Lang, accent: pData.User.Accent })
        markActive(true)
        setIdle(false)
      }
      if (pData.State === 'OUT') clearSticky() // keluar atau sesi habis: ingatan tampilan dihapus
      setWarn(0)
      setAuth(pData)
      return pData
    },
    [applyPrefs, markActive],
  )

  const refresh = useCallback(async () => {
    try {
      return apply(await apiFetch('/auth/status'))
    } catch {
      setAuth({ State: 'ERROR' })
      return null
    }
  }, [apply])

  useEffect(() => {
    refresh()
    onUnauthorized(refresh)
    return () => onUnauthorized(null)
  }, [refresh])

  // Setelah password benar: tanya "Percayai perangkat ini?" bila belum tepercaya
  const signedIn = useCallback(
    (pData) => {
      setAskTrust(!pData.Trusted)
      apply(pData)
    },
    [apply],
  )

  const lock = useCallback(
    async (pIdle) => {
      setIdle(pIdle === true)
      setAskTrust(false)
      setAuth(null) // isi layar langsung ditutup, tidak menunggu server
      try {
        await apiPost('/auth/lock')
      } catch {
        /* sesi di server habis sendiri dalam 6 menit */
      }
      await refresh()
    },
    [refresh],
  )

  // Keluar: perangkat dilupakan, berikutnya wajib password. pAll = semua perangkat akun ini
  const logout = useCallback(
    async (pAll) => {
      await apiPost(pAll ? '/auth/logout-all' : '/auth/logout')
      setAskTrust(false)
      await refresh()
    },
    [refresh],
  )

  const setUser = useCallback((pUser) => setAuth((v) => ({ ...v, User: pUser })), [])

  // =========================
  // TIMER TIDAK AKTIF
  // =========================
  const bActive = vAuth?.State === 'ACTIVE'
  useEffect(() => {
    if (!bActive) return undefined
    const aEvents = ['pointerdown', 'keydown', 'scroll', 'pointermove']
    const tick = () => {
      const dNow = Date.now()
      const nIdle = dNow - Number(readLocal(sKEY_ACTIVE) || dMarked.current)
      if (nIdle >= nIDLE_LOCK_MS) lock(true)
      else {
        setWarn(nIdle >= nIDLE_WARN_MS ? Math.ceil((nIDLE_LOCK_MS - nIdle) / 1000) : 0)
        // Dipakai tetapi tidak ada request: perpanjang sesi server
        if (nIdle < nKEEPALIVE_MS && dNow - lastApiAt() > nKEEPALIVE_MS) apiFetch('/auth/status').then((v) => v.State !== 'ACTIVE' && refresh(), () => {})
      }
    }
    const iTimer = setInterval(tick, 1000)
    aEvents.forEach((s) => window.addEventListener(s, markActive, { passive: true }))
    document.addEventListener('visibilitychange', tick) // HP dibuka lagi setelah lama tertidur
    return () => {
      clearInterval(iTimer)
      aEvents.forEach((s) => window.removeEventListener(s, markActive))
      document.removeEventListener('visibilitychange', tick)
    }
  }, [bActive, lock, markActive, refresh])

  const vValue = useMemo(
    () => ({ vAuth, vUser: vAuth?.User, bAskTrust, setAskTrust, bIdle, nWarn, refresh, signedIn, apply, lock, logout, setUser, markActive }),
    [vAuth, bAskTrust, bIdle, nWarn, refresh, signedIn, apply, lock, logout, setUser, markActive],
  )
  return <AuthContext.Provider value={vValue}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
