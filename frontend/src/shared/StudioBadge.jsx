// Label pengelola, sama seperti myfinaa. VITE_SERVICE=managed (dirawat AntiasTech) | powered (dikelola pemilik)
import { useId } from 'react'
import sLogo from '../assets/brand/antiastech-logo.svg?raw'
import sMark from '../assets/brand/antiastech-mark.svg'
import { usePrefs } from './PrefsContext.jsx'

export default function StudioBadge({ bMark = false, className = '' }) {
  const { t } = usePrefs()
  const sBy = t(import.meta.env.VITE_SERVICE === 'powered' ? 'poweredBy' : 'managedBy')
  // Satu halaman bisa memuat logo ini dua kali; id warnanya dibuat berbeda supaya yang satu tidak menghilangkan yang lain
  const sId = useId().replace(/\W/g, '')
  if (bMark) return <img src={sMark} alt={`${sBy} AntiasTech`} title={`${sBy} AntiasTech`} className={`studio-mark ${className}`} />
  return (
    <span className={`studio ${className}`}>
      {sBy} <span role="img" aria-label="AntiasTech" className="studio-logo" dangerouslySetInnerHTML={{ __html: sLogo.replace(/\bat(Left|Or|Right|Top)\b/g, `at$1${sId}`) }} />
    </span>
  )
}
