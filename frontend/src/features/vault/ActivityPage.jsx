// =========================
// AKTIVITAS: milik sendiri + semua perubahan di Berkas Bersama, 90 hari terakhir
// =========================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { initials } from '../../shared/initials.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import ColHead from '../../shared/table/ColHead.jsx'
import Pager from '../../shared/table/Pager.jsx'
import TableTools from '../../shared/table/TableTools.jsx'
import useTable from '../../shared/table/useTable.js'
import { useToast } from '../../shared/Toast.jsx'
import { Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { SelectionBar } from './ActionBars.jsx'
import Empty from './Empty.jsx'
import PickAll from './PickAll.jsx'
import useSelection from './useSelection.js'

const vICONS = {
  UPLOADED: 'upload', REPLACED: 'upload', DOWNLOADED: 'download', OPENED: 'eye', FOLDER_CREATED: 'folder', RENAMED: 'edit', MOVED: 'move', COPIED: 'copy', TRASHED: 'trash', PURGED: 'trash', RESTORED: 'restore',
  BIO_ON: 'fingerprint', BIO_OFF: 'fingerprint', DEVICE_TRUSTED: 'devices', DEVICE_REVOKED: 'logout', PIN_LOCKED: 'warning', PASSWORD_LOCKED: 'warning', LOGIN: 'user', REGISTERED: 'user', MAIL_ON: 'bell', MAIL_OFF: 'bell',
  WARRANTY_ADDED: 'warranty', WARRANTY_EDITED: 'edit', NOTIFY_SET: 'bell',
  SHARED: 'share', SHARE_ADDED: 'share', SHARE_EXTENDED: 'share', SHARE_ENDED: 'clock', SHARE_SHOWN: 'eye', SHARE_HIDDEN: 'eye-off', SHARE_MARKED: 'shield', SHARE_UNMARKED: 'shield', ACTIVITY_PURGED: 'trash',
}

export default function ActivityPage() {
  const { t, sLang } = usePrefs()
  const toast = useToast()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vData, setData] = useState(null)
  const load = useCallback(async () => {
    const v = await apiFetch('/vault/activity?every=true')
    setData({ ...v, Items: v.Items.map((x) => ({ ...x, sKey: String(x.Id), Name: x.Action === 'ACTIVITY_PURGED' ? t('nActivitiesOf', { n: x.Name }) : x.Name })) })
  }, [t])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const aCols = useMemo(() => [
    { sKey: 'at', sLabel: t('colTime'), sKind: 'date', get: (v) => v.At },
    { sKey: 'who', sLabel: t('colWho'), sKind: 'list', get: (v) => v.Who || t('someone') },
    { sKey: 'what', sLabel: t('colWhat'), sKind: 'list', get: (v) => v.Action, fmt: (s) => t(`a${s}`), by: (v) => t(`a${v.Action}`) },
    { sKey: 'name', sLabel: t('colItem'), sKind: 'text', get: (v) => [v.Name, v.Old].filter(Boolean).join(' ') },
  ], [t])
  const aRows = useMemo(() => vData?.Items ?? [], [vData])
  const vTable = useTable(aRows, aCols, 'aktivitas')
  const { aOut, aPage } = vTable
  const aCan = useMemo(() => aOut.filter((v) => !v.Fixed), [aOut]) // jejak "aktivitas dihapus permanen" tidak bisa dipilih
  const { aPicked, isPicked, toggle, selectAll, setMany, clear } = useSelection(aCan)
  useEffect(clear, [clear, vTable.vF.vCols])
  const aPageCan = aPage.filter((v) => !v.Fixed)
  const trash = () => run(async () => {
    const { Done: nDone, Id: iBatch } = await apiPost('/vault/activity/trash', { ids: aPicked.map((v) => v.Id) })
    clear()
    await load()
    toast.success(t('trashed', { name: t('nActivitiesOf', { n: nDone }) }), { sLabel: t('undo'), onPick: () => run(async () => (await apiPost('/vault/trash/restore', { kind: 'ACTIVITY', id: iBatch }), await load())) })
  })
  return (
    <>
      <h1 className="title-page">{t('activity')}</h1>
      <p className="mt-1 text-muted">{t('activityHint')}</p>
      <div className="mt-4 empty:hidden"><Notice>{sError}</Notice></div>
      {vData && !aRows.length && <Empty sTitle={t('activityEmpty')} />}
      {aRows.length > 0 && (
        <>
          <TableTools vTable={vTable} sHint={t('searchActivity')} />
          <div className="card items in-activity">
            <div className="list-head">
              <PickAll nPicked={aPageCan.filter((v) => isPicked(v.sKey)).length} nAll={aPageCan.length} onAll={() => setMany(aPageCan, true)} onClear={() => setMany(aPageCan, false)} />
              <div className="cols">{aCols.map((c) => <ColHead key={c.sKey} vTable={vTable} sKey={c.sKey} />)}</div>
            </div>
            <ul>
              {aPage.map((v) => (
                <li key={v.Id} className={`item activity-item ${isPicked(v.sKey) ? 'picked' : ''} ${aPicked.length ? 'picking' : ''}`}>
                  <label className="item-check">
                    {!v.Fixed && <input type="checkbox" checked={isPicked(v.sKey)} aria-label={t('selectItem', { name: `${t(`a${v.Action}`)} ${v.Name}` })} onChange={(e) => toggle(v.sKey, e.nativeEvent.shiftKey)} />}
                  </label>
                  <div className="activity-row">
                    <span className="activity-date">{formatDate(v.At, sLang, true)}</span>
                    <span className="activity-who"><span className={`avatar small ${v.Mine ? '' : 'other'}`} aria-hidden="true">{initials(v.Who)}</span><span className="truncate">{v.Who || t('someone')}</span></span>
                    <span className="activity-what"><Icon sName={vICONS[v.Action] ?? 'shield'} className={`icon-sm ${vICONS[v.Action] === 'warning' ? 'text-danger' : 'text-muted'}`} /><span className="min-w-0 wrap-anywhere">{t(`a${v.Action}`)}</span></span>
                    <span className="activity-name">
                      {v.Name && <b className="font-semibold">{v.Name}</b>}
                      {(v.Old || v.Shared) && <small className="block text-muted">{[v.Old && t('oldName', { name: v.Old }), v.Shared && t('titleShared')].filter(Boolean).join(', ')}</small>}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            {!vTable.aOut.length && <p className="none">{t('noResult')}</p>}
            <Pager {...vTable.vPager} />
          </div>
          {aPicked.length > 0 && <SelectionBar nCount={aPicked.length} nAll={aCan.length} bBusy={bBusy} onAll={selectAll} onClear={clear} aActions={[{ sIcon: 'trash', sLabel: t('toTrash'), bDanger: true, onPick: trash }]} />}
          {vData.More && <p className="mt-3 text-sm text-muted">{t('activityMore')}</p>}
        </>
      )}
    </>
  )
}
