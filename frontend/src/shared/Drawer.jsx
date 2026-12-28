// =========================
// MENU LAINNYA (HP): semua menu, bahasa, dan Pengaturan. Tutup: X, ketuk latar, Esc, atau pilih menu.
// =========================
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { aMAIN_MENU, aSETTINGS_MENU } from './menu.js'
import MenuList from './MenuList.jsx'
import { usePrefs } from './PrefsContext.jsx'
import IconButton from './IconButton.jsx'
import { initials } from './initials.js'
import StudioBadge from './StudioBadge.jsx'
import { LangToggle } from './Toggles.jsx'

export default function Drawer({ bOpen, onClose, nRequests }) {
  const { t } = usePrefs()
  const { vUser } = useAuth()
  const { pathname } = useLocation()

  useEffect(() => {
    onClose()
  }, [pathname, onClose])

  useEffect(() => {
    if (!bOpen) return undefined
    const key = (e) => e.key === 'Escape' && onClose()
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', key)
    }
  }, [bOpen, onClose])

  return (
    <div className={`drawer ${bOpen ? 'open' : ''}`}>
      <div className="drawer-shade" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={t('menu')} className="drawer-panel">
        <div className="drawer-head">
          <span className="avatar">{initials(vUser.DisplayName)}</span>
          <span className="min-w-0 flex-1">
            <b className="block truncate">{vUser.DisplayName}</b>
            <span className="block truncate text-sm text-muted">@{vUser.Username}</span>
          </span>
          <IconButton sIcon="close" sLabel={t('closeMenu')} onClick={onClose} />
        </div>
        <nav className="pt-3">
          <MenuList aItems={aMAIN_MENU} vBadges={{ '/shares': nRequests }} />
          <p className="drawer-group">{t('settings')}</p>
          <MenuList aItems={aSETTINGS_MENU} />
        </nav>
        <div className="drawer-foot"><LangToggle /><StudioBadge /></div>
      </aside>
    </div>
  )
}
