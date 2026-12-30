// Logo dan nama AntiasTech, tanpa tulisan lain. bMark = lambangnya saja (menu samping yang diciutkan)
import { useId } from 'react'
import sLogo from '../assets/brand/antiastech-logo.svg?raw'
import sMark from '../assets/brand/antiastech-mark.svg'

export default function StudioBadge({ bMark = false, className = '' }) {
  // Satu halaman bisa memuat logo ini dua kali; id warnanya dibuat berbeda supaya yang satu tidak menghilangkan yang lain
  const sId = useId().replace(/\W/g, '')
  if (bMark) return <img src={sMark} alt="AntiasTech" title="AntiasTech" className={`studio-mark ${className}`} />
  return (
    <span className={`studio ${className}`}>
      <span role="img" aria-label="AntiasTech" className="studio-logo" dangerouslySetInnerHTML={{ __html: sLogo.replace(/\bat(Left|Or|Right|Top)\b/g, `at$1${sId}`) }} />
    </span>
  )
}
