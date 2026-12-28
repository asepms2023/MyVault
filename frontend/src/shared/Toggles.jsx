// =========================
// TOMBOL TEMA & BAHASA (navbar)
// =========================
import IconButton from './IconButton.jsx'
import { usePrefs } from './PrefsContext.jsx'
import useLang from './useLang.js'
import useSavePrefs from './useSavePrefs.js'

export function LangToggle({ bCompact = false }) {
  const { sLang } = usePrefs()
  const change = useLang()
  const sOther = sLang === 'EN' ? 'ID' : 'EN'
  if (bCompact) return <button type="button" className="lang-one" aria-label={sOther === 'EN' ? 'English' : 'Bahasa Indonesia'} onClick={() => change(sOther)}>{sOther}</button>
  return (
    <div role="group" aria-label="Bahasa / Language" className="seg lang">
      {['ID', 'EN'].map((s) => <button key={s} type="button" aria-pressed={sLang === s} onClick={() => change(s)}>{s}</button>)}
    </div>
  )
}

export function ThemeToggle() {
  const { sTheme, t } = usePrefs()
  const { save } = useSavePrefs()
  const bDark = sTheme === 'DARK'
  return <IconButton sIcon={bDark ? 'sun' : 'moon'} sLabel={t(bDark ? 'toLight' : 'toDark')} onClick={() => save({ theme: bDark ? 'LIGHT' : 'DARK' })} />
}
