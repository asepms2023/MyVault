// =========================
// TOMBOL TEMA & BAHASA (navbar), gaya pil seperti di portofolio
// =========================
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'
import useSavePrefs from './useSavePrefs.js'

export function LangToggle() {
  const { sLang } = usePrefs()
  const { save } = useSavePrefs()
  return (
    <div role="group" aria-label="Bahasa / Language" className="lang-toggle">
      <span aria-hidden="true" className={`lang-thumb ${sLang === 'EN' ? 'right' : ''}`} />
      {['ID', 'EN'].map((s) => (
        <button key={s} type="button" aria-pressed={sLang === s} onClick={() => sLang !== s && save({ lang: s })}>
          {s}
        </button>
      ))}
    </div>
  )
}

export function ThemeToggle() {
  const { sTheme, t } = usePrefs()
  const { save } = useSavePrefs()
  const bDark = sTheme === 'DARK'
  return <IconButton sIcon={bDark ? 'sun' : 'moon'} sLabel={t(bDark ? 'toLight' : 'toDark')} onClick={() => save({ theme: bDark ? 'LIGHT' : 'DARK' })} />
}

export function IconButton({ sIcon, sLabel, ...vProps }) {
  return (
    <button type="button" aria-label={sLabel} title={sLabel} className="icon-btn" {...vProps}>
      <Icon sName={sIcon} />
    </button>
  )
}
