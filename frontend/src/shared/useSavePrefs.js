// =========================
// SIMPAN TEMA / BAHASA / WARNA
// Layar berubah seketika. Kalau sudah masuk, pilihan disimpan ke akun agar sama di semua perangkat.
// =========================
import { useCallback, useState } from 'react'
import { apiPut } from './api.service.js'
import { useAuth } from './AuthContext.jsx'
import { usePrefs } from './PrefsContext.jsx'

export default function useSavePrefs() {
  const { sTheme, sLang, sAccent, applyPrefs } = usePrefs()
  const { vAuth, setUser } = useAuth()
  const [sError, setError] = useState('')

  const save = useCallback(
    async (pChange) => {
      const vNew = { theme: sTheme, lang: sLang, accent: sAccent, ...pChange }
      applyPrefs(vNew)
      setError('')
      if (vAuth?.State !== 'ACTIVE') return
      try {
        setUser(await apiPut('/account/preferences', vNew))
      } catch (vErr) {
        setError(vErr.message)
      }
    },
    [sTheme, sLang, sAccent, applyPrefs, vAuth?.State, setUser],
  )
  return { save, sError }
}
