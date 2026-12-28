// =========================
// MENU KELUAR: kunci, keluar dari perangkat ini, keluar dari semua perangkat
// bAvatar: tombolnya inisial nama (HP). bUp: menu terbuka ke atas (menu samping laptop)
// =========================
import { useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { useConfirm } from './Confirm.jsx'
import Icon from './Icon.jsx'
import { initials } from './initials.js'
import { usePrefs } from './PrefsContext.jsx'
import IconButton from './IconButton.jsx'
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

export default function LogoutMenu({ bAvatar = false, bUp = false }) {
  const { t } = usePrefs()
  const { vAuth, vUser, lock, logout } = useAuth()
  const ask = useConfirm()
  const { bBusy, sError, run } = useAction()
  const [bOpen, setOpen] = useState(false)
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

  const toggle = () => setOpen((b) => !b)
  const outAll = async () => {
    setOpen(false)
    if (await ask({ sTitle: t('outAllAsk'), sBody: `${t('outAllHint')}.`, sOk: t('outAll'), bDanger: true })) run(() => logout(true))
  }

  return (
    <div ref={vBox} className={`out ${bUp ? 'up' : ''}`}>
      {bAvatar ? <button type="button" className="avatar" aria-label={t('signOut')} title={t('signOut')} aria-haspopup="menu" aria-expanded={bOpen} onClick={toggle}>{initials(vUser.DisplayName)}</button> : <IconButton sIcon="logout" sLabel={t('signOut')} aria-haspopup="menu" aria-expanded={bOpen} onClick={toggle} />}
      {bOpen && (
        <div role="menu" className="out-menu">
          {bAvatar && <p className="out-name"><b className="block truncate">{vUser.DisplayName}</b><small>@{vUser.Username}</small></p>}
          {/* Kunci hanya berguna di perangkat tepercaya (masuk lagi dengan PIN) */}
          {vAuth.Trusted && <Item sIcon="lock" sLabel={t('lockNow')} sHint={t('lockNowHint')} onClick={() => lock(false)} disabled={bBusy} />}
          <Item sIcon="logout" sLabel={t('outDevice')} sHint={t('outDeviceHint')} onClick={() => run(() => logout(false))} disabled={bBusy} />
          <Item
            sIcon="devices"
            bDanger
            sLabel={t('outAll')}
            sHint={t('outAllHint')}
            onClick={outAll}
            disabled={bBusy}
          />
          {sError && <p role="alert" className="notice notice-error">{sError}</p>}
        </div>
      )}
    </div>
  )
}
