// =========================
// BAR TINDAKAN: saat ada yang dipilih, dan saat ada yang siap ditempel
// =========================
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { Button } from '../../shared/ui.jsx'

// aActions: { sIcon, sLabel, sKeys, bDanger, onPick }
export function SelectionBar({ nCount, nAll, onAll, onClear, aActions, bBusy }) {
  const { t } = usePrefs()
  return (
    <div role="toolbar" aria-label={t('selected', { n: nCount })} className="action-bar">
      <IconButton sIcon="close" sLabel={t('clearSelection')} onClick={onClear} />
      <span className="action-count">{t('selected', { n: nCount })}</span>
      {nCount < nAll && <button type="button" className="link" title="Ctrl+A" onClick={onAll}>{t('selectAllN', { n: nAll })}</button>}
      <span className="action-buttons">
        {aActions.map((v) => (
          <button key={v.sIcon} type="button" disabled={bBusy} title={v.sKeys} onClick={v.onPick} className={`action ${v.bDanger ? 'danger' : ''}`}>
            <Icon sName={v.sIcon} />
            {v.sLabel}
          </button>
        ))}
      </span>
    </div>
  )
}

export function PasteBar({ vClip, onPaste, onCancel, bBusy }) {
  const { t } = usePrefs()
  return (
    <div role="status" className="action-bar">
      <span className="action-count min-w-0 flex-1 truncate">{t(vClip.bCut ? 'readyMove' : 'readyCopy', { n: vClip.aItems.length })}</span>
      <Button sKind="plain" onClick={onCancel}>{t('cancel')}</Button>
      <Button bBusy={bBusy} title="Ctrl+V" onClick={onPaste}>{t('pasteHere')}</Button>
    </div>
  )
}
