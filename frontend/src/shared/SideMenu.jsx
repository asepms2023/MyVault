// =========================
// MENU: samping kiri (laptop, bisa diciutkan jadi ikon) dan bawah (HP)
// Menu membuka tempat terakhir di dalamnya; menekan menu yang sedang aktif kembali ke halaman utamanya.
// =========================
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import Icon from './Icon.jsx'
import IconButton from './IconButton.jsx'
import { initials } from './initials.js'
import Logo from './Logo.jsx'
import { aMAIN_MENU } from './menu.js'
import { menuTarget, rootOf } from './menuMemory.js'
import { usePrefs } from './PrefsContext.jsx'
import StorageMeter from './StorageMeter.jsx'
import StudioBadge from './StudioBadge.jsx'

function useRoot() {
  const { pathname } = useLocation()
  const [sPlace, setPlace] = useState('/')
  useEffect(() => {
    const on = (e) => setPlace(e.detail)
    window.addEventListener('menu-place', on)
    return () => window.removeEventListener('menu-place', on)
  }, [])
  return rootOf(pathname, sPlace)
}

export function MenuLink({ vItem, sRoot, nBadge, bSlim, className = 'side-item', children }) {
  const { t } = usePrefs()
  const vNavigate = useNavigate()
  const bOn = sRoot === vItem.sPath
  // Tujuan dibaca saat ditekan, karena tempat terakhir terus berubah
  const go = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
    e.preventDefault()
    vNavigate(menuTarget(vItem.sPath, bOn))
  }
  return (
    <Link to={vItem.sPath} onClick={go} aria-current={bOn ? 'page' : undefined} title={bSlim ? t(vItem.sLabel) : undefined} aria-label={bSlim ? t(vItem.sLabel) : undefined} className={`${className} ${bOn ? 'active' : ''}`}>
      <Icon sName={vItem.sIcon} />
      {!bSlim && <span className="truncate">{t(vItem.sLabel)}</span>}
      {nBadge > 0 && <span className="badge" aria-label={t('nRequests', { n: nBadge })}>{nBadge}</span>}
      {children}
    </Link>
  )
}

export function SideMenu({ nRequests, bSlim, onSlim, onLogout }) {
  const { t } = usePrefs()
  const { vUser } = useAuth()
  const sRoot = useRoot()
  return (
    <aside className={`side laptop-only ${bSlim ? 'slim' : ''}`}>
      <div className="side-head">
        <Link to="/" aria-label="simpanaa"><Logo sKind={bSlim ? 'icon' : 'row'} /></Link>
        <IconButton sIcon="panel" sLabel={t(bSlim ? 'sideWide' : 'sideSlim')} onClick={onSlim} className={bSlim ? 'turned' : ''} />
      </div>
      <nav aria-label={t('menu')} className="side-nav">
        {aMAIN_MENU.map((v) => <MenuLink key={v.sPath} vItem={v} {...{ sRoot, bSlim }} nBadge={v.sPath === '/shares' ? nRequests : 0} />)}
        <MenuLink vItem={{ sPath: '/settings', sLabel: 'settings', sIcon: 'gear' }} {...{ sRoot, bSlim }} />
      </nav>
      <div className="side-foot">
        {!bSlim && <StorageMeter />}
        <div className="side-user">
          <span className="avatar" title={vUser.DisplayName}>{initials(vUser.DisplayName)}</span>
          {!bSlim && <span className="min-w-0 flex-1"><b className="block truncate">{vUser.DisplayName}</b><small className="block truncate text-muted">@{vUser.Username}</small></span>}
          {onLogout}
        </div>
        <StudioBadge bMark={bSlim} />
      </div>
    </aside>
  )
}

const pick = (pPath) => aMAIN_MENU.find((v) => v.sPath === pPath)
const aBOTTOM = [pick('/'), pick('/warranty'), null, pick('/shares')] // Bersama ada di Lainnya

export function BottomNav({ nRequests, onMore, bMore }) {
  const { t } = usePrefs()
  const sRoot = useRoot()
  const vNavigate = useNavigate()
  const bFiles = sRoot === '/' || sRoot === '/shared'
  const add = () => {
    if (bFiles) window.dispatchEvent(new Event('add-files'))
    else vNavigate(sRoot === '/warranty' ? '/warranty' : '/', { state: { bAdd: true } })
  }
  const bOther = !aBOTTOM.some((v) => v?.sPath === sRoot)
  return (
    <nav aria-label={t('menu')} className="bottom-nav phone-only">
      {aBOTTOM.map((v) => (v ? <MenuLink key={v.sPath} vItem={v} sRoot={sRoot} className="bottom-item" nBadge={v.sPath === '/shares' ? nRequests : 0} /> : <span key="add" className="bottom-item"><button type="button" aria-label={t('add')} onClick={add} className="bottom-add"><Icon sName="plus" /></button></span>))}
      <button type="button" aria-expanded={bMore} onClick={onMore} className={`bottom-item ${bOther ? 'active' : ''}`}><Icon sName="menu" />{t('more')}</button>
    </nav>
  )
}
