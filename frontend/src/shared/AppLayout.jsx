// =========================
// KERANGKA APLIKASI
// - Laptop : menu kiri (bisa diciutkan) + bar atas berisi pencarian, bahasa, tema, lonceng
// - HP     : bar atas ringkas + menu bawah dengan tombol tambah di tengah; menu lain ada di "Lainnya"
// =========================
import { useCallback, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import NoticeBell from '../features/notice/NoticeBell.jsx'
import useCounts from '../features/notice/useCounts.js'
import { useMarkRunner } from '../features/share/marks.js'
import { ClipboardProvider } from '../features/vault/ClipboardContext.jsx'
import { ConflictProvider } from '../features/vault/ConflictContext.jsx'
import { UploadProvider } from '../features/vault/UploadContext.jsx'
import Drawer from './Drawer.jsx'
import LockWarning from './LockWarning.jsx'
import Logo from './Logo.jsx'
import LogoutMenu from './LogoutMenu.jsx'
import useScrollMemory from './scrollMemory.js'
import { SearchProvider, TopSearch } from './SearchContext.jsx'
import { BottomNav, SideMenu } from './SideMenu.jsx'
import { readLocal, writeLocal } from './storage.js'
import StudioBadge from './StudioBadge.jsx'
import { LangToggle, ThemeToggle } from './Toggles.jsx'

const sKEY_SLIM = 'MYV_SIDE'

export default function AppLayout() {
  const { Unread: nUnread, Requests: nRequests, load: loadCounts } = useCounts()
  const [bDrawer, setDrawer] = useState(false)
  const [bSlim, setSlim] = useState((readLocal(sKEY_SLIM) ?? (window.innerWidth < 1200 ? 'SLIM' : 'WIDE')) === 'SLIM') // laptop kecil: ikon saja, supaya nama file tidak terpotong
  const closeDrawer = useCallback(() => setDrawer(false), [])
  useScrollMemory()
  useMarkRunner()
  const slim = () => {
    writeLocal(sKEY_SLIM, bSlim ? 'WIDE' : 'SLIM')
    setSlim(!bSlim)
  }
  return (
    <SearchProvider>
      <div className="shell">
        <SideMenu {...{ nRequests, bSlim }} onSlim={slim} onLogout={<LogoutMenu bUp />} />
        <div className="shell-main">
          <header className="nav">
            <div className="nav-row">
              <Link to="/" className="phone-only" aria-label="simpanaa"><Logo /></Link>
              <TopSearch />
              <span className="nav-right">
                <span className="laptop-only"><LangToggle /></span>
                <ThemeToggle />
                <NoticeBell nUnread={nUnread} onChanged={loadCounts} />
                <span className="phone-only"><LogoutMenu bAvatar /></span>
              </span>
            </div>
          </header>
          <LockWarning />
          <main className="page">
            <ConflictProvider>
              <UploadProvider>
                <ClipboardProvider>
                  <Outlet context={{ loadCounts }} />
                </ClipboardProvider>
              </UploadProvider>
            </ConflictProvider>
            <footer className="page-foot phone-only"><StudioBadge /></footer>
          </main>
        </div>
      </div>
      <BottomNav nRequests={nRequests} bMore={bDrawer} onMore={() => setDrawer(true)} />
      <Drawer bOpen={bDrawer} onClose={closeDrawer} nRequests={nRequests} />
    </SearchProvider>
  )
}
