// =========================
// LOGO simpanaa. Warnanya TIDAK mengikuti warna aksen; hanya ada versi latar terang dan latar gelap.
// sKind: row (navbar) | full (login, dengan tagline sesuai bahasa) | icon (menu diciutkan)
// =========================
import sFullEn from '../assets/brand/logo-lengkap-en.svg'
import sFullEnDark from '../assets/brand/logo-lengkap-en-gelap.svg'
import sFullId from '../assets/brand/logo-lengkap-id.svg'
import sFullIdDark from '../assets/brand/logo-lengkap-id-gelap.svg'
import sIcon from '../assets/brand/ikon.svg'
import sIconDark from '../assets/brand/ikon-gelap.svg'
import sRow from '../assets/brand/logo-horizontal.svg'
import sRowDark from '../assets/brand/logo-horizontal-gelap.svg'
import { usePrefs } from './PrefsContext.jsx'

const vFILES = { row: [sRow, sRowDark], icon: [sIcon, sIconDark], fullID: [sFullId, sFullIdDark], fullEN: [sFullEn, sFullEnDark] }

export default function Logo({ sKind = 'row', bDark, className = '' }) {
  const { sTheme, sLang } = usePrefs()
  const [sLight, sDark] = vFILES[sKind === 'full' ? `full${sLang}` : sKind]
  return <img src={bDark ?? sTheme === 'DARK' ? sDark : sLight} alt="simpanaa" draggable={false} className={`logo-${sKind} ${className}`} />
}
