// Judul halaman dengan tombol kembali ke tempat di atasnya (folder induk, daftar link, dan seterusnya).
// Tujuannya tetap, bukan riwayat browser, sehingga tetap benar bila halaman dibuka langsung dari link atau QR.
import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'

export default function BackTitle({ sTo, sToName, vDrop, children }) {
  const { t } = usePrefs()
  const sLabel = t('backTo', { name: sToName })
  return (
    <div className="back-title">
      <Link to={sTo} aria-label={sLabel} title={sLabel} className="back-btn" {...vDrop}><Icon sName="left" /></Link>
      <h1 className="title-page min-w-0 wrap-anywhere">{children}</h1>
    </div>
  )
}
