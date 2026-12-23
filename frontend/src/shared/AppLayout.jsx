// =========================
// KERANGKA APLIKASI
// - Laptop : logo, Berkas, tema, bahasa, pengaturan, keluar
// - HP     : tombol menu (laci), judul halaman, tema, bahasa, keluar
// =========================
import { useCallback, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import Drawer from './Drawer.jsx'
import Icon from './Icon.jsx'
import LockWarning from './LockWarning.jsx'
import Logo from './Logo.jsx'
import LogoutMenu from './LogoutMenu.jsx'
import { usePrefs } from './PrefsContext.jsx'
import { aMAIN_MENU } from './menu.js'
import { ClipboardProvider } from '../features/vault/ClipboardContext.jsx'
import { ConflictProvider } from '../features/vault/ConflictContext.jsx'
import { UploadProvider } from '../features/vault/UploadContext.jsx'
import NoticeBell from '../features/notice/NoticeBell.jsx'
import useCounts from '../features/notice/useCounts.js'
import { IconButton, LangToggle, ThemeToggle } from './Toggles.jsx'

export default function AppLayout() {
  const { t } = usePrefs()
  const { pathname } = useLocation()
  const { Unread: nUnread, Requests: nRequests, load: loadCounts } = useCounts()
  const [bDrawer, setDrawer] = useState(false)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  return (
    <div className="screen">
      <header className="nav">
        <div className="nav-row">
          <span className="phone-only min-w-0 items-center gap-1">
            <IconButton sIcon="menu" sLabel={t('menu')} aria-expanded={bDrawer} onClick={() => setDrawer(true)} />
            <h1 className="nav-title">{t(pathname.startsWith('/settings') ? 'settings' : pathname === '/notices' ? 'notices' : (aMAIN_MENU.find((v) => v.sPath === pathname || (v.sPath !== '/' && pathname.startsWith(`${v.sPath}/`)))?.sLabel ?? 'files'))}</h1>
          </span>
          <Link to="/" className="nav-brand laptop-only">
            <Logo /> <span className="nav-name">MyVault</span>
          </Link>
          <nav className="nav-links laptop-only">
            {aMAIN_MENU.map((v) => (
              <NavLink key={v.sPath} to={v.sPath} end className="nav-link"><Icon sName={v.sIcon} />{t(v.sLabel)}{v.sPath === '/shares' && nRequests > 0 && <span className="badge" aria-label={t('nRequests', { n: nRequests })}>{nRequests}</span>}</NavLink>
            ))}
          </nav>
          <span className="nav-right">
            <ThemeToggle />
            <LangToggle />
            <NoticeBell nUnread={nUnread} onChanged={loadCounts} />
            <NavLink to="/settings" aria-label={t('settings')} title={t('settings')} className="icon-btn laptop-only">
              <Icon sName="gear" />
            </NavLink>
            <LogoutMenu />
          </span>
        </div>
      </header>
      <Drawer bOpen={bDrawer} onClose={closeDrawer} nRequests={nRequests} />
      <LockWarning />
      <main className="page">
        <ConflictProvider>
          <UploadProvider>
            <ClipboardProvider>
              <Outlet context={{ loadCounts }} />
            </ClipboardProvider>
          </UploadProvider>
        </ConflictProvider>
      </main>
    </div>
  )
}
