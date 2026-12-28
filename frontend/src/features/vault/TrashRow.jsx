// Satu baris di Sampah
import { Link } from 'react-router-dom'
import { formatDate } from '../../shared/format.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button } from '../../shared/ui.jsx'
import Icon from '../../shared/Icon.jsx'
import IconButton from '../../shared/IconButton.jsx'
import Thumb from './Thumb.jsx'

export default function TrashRow({ vItem, bFolder, sFrom, bBusy, bPicked, bPicking, onPick, onAct }) {
  const { t, sLang } = usePrefs()
  const vLeft = <span className={`pill ${vItem.DaysLeft <= 7 ? 'warn' : 'ok'}`}>{t('daysLeft', { n: vItem.DaysLeft })}</span>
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
            <span className="item-sub"><span className="phone-inline">{sFrom}</span>{vItem.Shared && <span className="item-info">{t('trashedBy', { name: vItem.By })}</span>}</span>
            <span className="phone-block mt-1">{vLeft}</span>
          </span>
        </span>
        <span className="cell truncate">{sFrom}</span>
        <span className="cell">{formatDate(vItem.Trashed, sLang)}</span>
        <span className="cell">{vLeft}</span>
      </div>
      <span className="trash-actions">
        {vItem.Ended ? <Link to={`/shares/${vItem.Id}`} className="btn btn-plain btn-sm">{t('openAgainShort')}</Link> : <Button sKind="plain" className="btn-sm btn-icon" disabled={bBusy} onClick={() => onAct('restore')}><Icon sName="restore" className="icon-sm" /> {t('restore')}</Button>}
        <IconButton sIcon="trash" sLabel={`${t('purge')}: ${vItem.Name}`} className="text-danger" disabled={bBusy} onClick={() => onAct('purge')} />
      </span>
    </li>
  )
}
