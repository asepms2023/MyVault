// Satu baris di Sampah. Hapus permanen perlu ditekan dua kali.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatBytes, formatDate } from '../../shared/format.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button } from '../../shared/ui.jsx'
import Thumb from './Thumb.jsx'

export default function TrashRow({ vItem, bFolder, bBusy, bPicked, bPicking, onPick, onAct }) {
  const { t, sLang } = usePrefs()
  const [bSure, setSure] = useState(false)
  const bShare = vItem.Type === 'SHARE'
  const sKind = bShare ? t(vItem.Ended ? 'trashShareEnded' : 'trashShare') : t(`kindOne${bFolder ? 'FOLDER' : vItem.Kind}`)
  const sSize = bFolder ? t('nItems', { n: vItem.Count }) : formatBytes(vItem.Size, sLang)
  return (
    <li className={`item trash-item ${bPicked ? 'picked' : ''} ${bPicking ? 'picking' : ''}`}>
      <label className="item-check">
        <input type="checkbox" checked={bPicked} aria-label={t('selectItem', { name: vItem.Name })} onChange={(e) => onPick(e.nativeEvent.shiftKey)} />
      </label>
      <div className="item-link">
        <span className="item-main">
          <Thumb vItem={vItem} bFolder={bFolder} />
          <span className="item-text">
            <span className="item-name">{vItem.Name}</span>
            <span className="item-sub">
              <span className="phone-inline">{bShare && `${sKind}, `}{sSize}, {t('daysLeft', { n: vItem.DaysLeft })}</span>
              <span className="laptop-inline">{sKind}</span>
              {vItem.Shared && `, ${t('trashedBy', { name: vItem.By })}`}
            </span>
          </span>
        </span>
        <span className="cell">{formatDate(vItem.Trashed, sLang, true)}</span>
        <span className="cell">{sSize}</span>
        <span className="cell">{t('nDays', { n: vItem.DaysLeft })}</span>
      </div>
      <span className="trash-actions">
        {vItem.Ended ? (
          <Link to={`/shares/${vItem.Id}`} className="btn btn-plain">{t('openAgainShort')}</Link>
        ) : (
          <Button sKind="plain" disabled={bBusy} onClick={() => onAct('restore')}>{t('restore')}</Button>
        )}
        <Button sKind="danger" disabled={bBusy} onClick={() => (bSure ? onAct('purge') : setSure(true))}>{t(bSure ? 'purgeSure' : 'purge')}</Button>
      </span>
    </li>
  )
}
