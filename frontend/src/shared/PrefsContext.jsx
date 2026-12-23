// =========================
// BAHASA, TEMA, WARNA AKSEN
// Sebelum login dibaca dari browser; setelah login mengikuti pilihan akun.
// =========================
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import en from '../i18n/en.js'
import id from '../i18n/id.js'
import { accentVars, isHex, sDEFAULT_ACCENT } from './accent.js'
import { setApiLang } from './api.service.js'
import { paintFavicon } from './favicon.js'
import { readLocal, writeLocal } from './storage.js'

const vDICT = { ID: id, EN: en }
const PrefsContext = createContext(null)

export function PrefsProvider({ children }) {
  const [sLang, setLang] = useState(readLocal('MYV_LANG') === 'EN' ? 'EN' : 'ID')
  const [sTheme, setTheme] = useState(readLocal('MYV_THEME') === 'DARK' ? 'DARK' : 'LIGHT')
  const [sAccent, setAccent] = useState(isHex(readLocal('MYV_ACCENT')) ? readLocal('MYV_ACCENT') : sDEFAULT_ACCENT)
  const [sGuestAccent, setGuestAccent] = useState(null) // warna pengirim di halaman penerima; tidak disimpan
  setApiLang(sLang)

  useEffect(() => {
    document.documentElement.lang = sLang.toLowerCase()
    writeLocal('MYV_LANG', sLang)
  }, [sLang])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = sTheme.toLowerCase()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sTheme === 'DARK' ? '#131417' : '#F5F6F8')
    writeLocal('MYV_THEME', sTheme)
  }, [sTheme])

  useLayoutEffect(() => {
    const vVars = accentVars(sGuestAccent ?? sAccent, sTheme === 'DARK')
    for (const [sName, sValue] of Object.entries(vVars)) document.documentElement.style.setProperty(sName, sValue)
    paintFavicon(vVars)
    if (!sGuestAccent) writeLocal('MYV_ACCENT', sAccent)
  }, [sAccent, sGuestAccent, sTheme])

  const applyPrefs = useCallback((pPrefs) => {
    setTheme(pPrefs.theme)
    setLang(pPrefs.lang)
    setAccent(pPrefs.accent)
  }, [])

  const t = useCallback(
    (pKey, pArgs) => {
      let sText = vDICT[sLang][pKey] ?? pKey
      for (const [sName, vValue] of Object.entries(pArgs ?? {})) sText = sText.replace(`{${sName}}`, () => vValue)
      return sText
    },
    [sLang],
  )

  const vValue = useMemo(() => ({ t, sLang, sTheme, sAccent, setAccent, setGuestAccent, applyPrefs }), [t, sLang, sTheme, sAccent, applyPrefs])
  return <PrefsContext.Provider value={vValue}>{children}</PrefsContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function usePrefs() {
  return useContext(PrefsContext)
}
