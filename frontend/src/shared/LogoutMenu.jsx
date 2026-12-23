// =========================
// MENU KELUAR (navbar): kunci, keluar dari perangkat ini, keluar dari semua perangkat
// =========================
import { useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'
import { IconButton } from './Toggles.jsx'
import useAction from './useAction.js'

function Item({ sIcon, sLabel, sHint, bDanger, ...vProps }) {
  return (
    <button type="button" role="menuitem" className={`out-item ${bDanger ? 'danger' : ''}`} {...vProps}>
      <Icon sName={sIcon} />
      <span>
        <b>{sLabel}</b>
        <small>{sHint}</small>
      </span>
    </button>
  )
}

export default function LogoutMenu() {
  const { t } = usePrefs()
  const { vAuth, lock, logout } = useAuth()
  const { bBusy, sError, run } = useAction()
  const [bOpen, setOpen] = useState(false)
  const [bSure, setSure] = useState(false)
  const vBox = useRef(null)

  useEffect(() => {
    if (!bOpen) return undefined
    const away = (e) => !vBox.current?.contains(e.target) && setOpen(false)
    const key = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [bOpen])

  return (
    <div ref={vBox} className="out">
      <IconButton sIcon="logout" sLabel={t('signOut')} aria-haspopup="menu" aria-expanded={bOpen} onClick={() => (setSure(false), setOpen((b) => !b))} />
      {bOpen && (
        <div role="menu" className="out-menu">
          {/* Kunci hanya berguna di perangkat tepercaya (masuk lagi dengan PIN) */}
          {vAuth.Trusted && <Item sIcon="lock" sLabel={t('lockNow')} sHint={t('lockNowHint')} onClick={() => lock(false)} disabled={bBusy} />}
          <Item sIcon="logout" sLabel={t('outDevice')} sHint={t('outDeviceHint')} onClick={() => run(() => logout(false))} disabled={bBusy} />
          <Item
            sIcon="devices"
            bDanger
            sLabel={t(bSure ? 'outAllSure' : 'outAll')}
            sHint={t('outAllHint')}
            onClick={() => (bSure ? run(() => logout(true)) : setSure(true))}
            disabled={bBusy}
          />
          {sError && <p role="alert" className="notice notice-error">{sError}</p>}
        </div>
      )}
    </div>
  )
}
