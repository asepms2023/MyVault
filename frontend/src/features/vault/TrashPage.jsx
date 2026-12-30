// =========================
// SAMPAH: pulihkan atau hapus permanen (otomatis setelah 30 hari). Hapus permanen selalu ditanya dulu.
// =========================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { useConfirm } from '../../shared/Confirm.jsx'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import ColHead from '../../shared/table/ColHead.jsx'
import Pager from '../../shared/table/Pager.jsx'
import TableTools from '../../shared/table/TableTools.jsx'
import useTable from '../../shared/table/useTable.js'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { Button } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { SelectionBar } from './ActionBars.jsx'
import { bulkSend } from './bulkApi.js'
import Empty from './Empty.jsx'
import { colDate, colName, toRows } from './fileColumns.js'
import PickAll from './PickAll.jsx'
import TrashRow from './TrashRow.jsx'
import useSelection, { toRefs } from './useSelection.js'
import useShortcuts from './useShortcuts.js'

const vFROM = { SHARE: 'shares', WARRANTY: 'warranties', NOTICE: 'notices', ACTIVITY: 'activity' }

// Notifikasi dan aktivitas: sekali hapus menjadi satu baris, dengan jumlah dan rentang tanggalnya
function logName(v, t, pLang) {
  if (v.Type !== 'NOTICE' && v.Type !== 'ACTIVITY') return v.Name
  const [sFrom, sTo] = [formatDate(v.From, pLang), formatDate(v.To, pLang)]
  return `${t(v.Type === 'NOTICE' ? 'nNoticesOf' : 'nActivitiesOf', { n: v.Count })}, ${sFrom === sTo ? sTo : `${sFrom} – ${sTo}`}`
}

export default function TrashPage() {
  const { t, sLang } = usePrefs()
  const toast = useToast()
  const ask = useConfirm()
  const { bBusy, sError, run, runLoad } = useAction()
  const [aItems, setItems] = useState(null)
  useErrorToast(sError)

  // Tanggal di halaman ini = tanggal dihapus. Server sudah mengurutkan dari yang terbaru.
  const load = useCallback(async () => setItems((await apiFetch('/vault/trash')).map((v) => ({ ...v, Name: logName(v, t, sLang), Updated: v.Trashed }))), [t, sLang])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const from = useCallback(({ vItem: v }) => (vFROM[v.Type] ? t(vFROM[v.Type]) : v.Warranty !== undefined ? [t('warranties'), v.Warranty].filter(Boolean).join(' / ') : [t(v.Shared ? 'titleShared' : 'titleMine'), v.Where].filter(Boolean).join(' / ')), [t])
  const aRows = useMemo(() => (aItems ?? []).map((v) => toRows(v.Type === 'FILE' ? [] : [v], v.Type === 'FILE' ? [v] : [])[0]), [aItems])
  const aCols = useMemo(() => [
    colName(t),
    { sKey: 'from', sLabel: t('colFrom'), sKind: 'list', get: from },
    colDate(t, t('colTrashed')),
    { sKey: 'left', sLabel: t('colLeft'), sKind: 'list', get: (r) => (r.vItem.DaysLeft <= 7 ? 'WEEK' : 'LATER'), fmt: (s) => t(`left${s}`), aOrder: ['WEEK', 'LATER'], by: (r) => r.vItem.DaysLeft, aSortNames: [t('leftFirst'), t('leftLast')] },
  ], [t, from])
  const vTable = useTable(aRows, aCols, 'sampah')
  const { aOut, aPage } = vTable
  const { aPicked, isPicked, toggle, selectAll, setMany, clear } = useSelection(aOut)
  useEffect(clear, [clear, vTable.vF.vCols])

  const send = (pRows, pAction) => run(async () => {
    try {
      const v = await bulkSend(pAction, toRefs(pRows))
      toast.clear()
      if (v.Errors.length) toast.error(v.Errors.join('. '))
      if (v.Done) toast.success(t(pAction === 'restore' ? 'restoredMany' : 'purgedMany', { n: v.Done }))
      clear()
      if (pRows.some((r) => r.vItem.Type === 'NOTICE')) window.dispatchEvent(new Event('notices-changed'))
    } finally {
      await load()
    }
  })
  async function act(pRows, pAction) {
    if (!pRows.length) return
    const aNames = pRows.map((v) => v.vItem.Name)
    const bRestore = pAction === 'restore'
    if (bRestore && pRows.length === 1) send(pRows, pAction)
    else if (await ask({ sTitle: t(bRestore ? 'restoreAsk' : 'purgeAsk', { n: pRows.length }), sBody: t(bRestore ? 'restoreText' : 'purgeText'), aNames, sOk: t(bRestore ? 'restore' : 'purge'), bDanger: !bRestore })) send(pRows, pAction)
  }

  useShortcuts({ selectAll, clear, remove: () => act(aPicked, 'purge'), take: () => '', paste: () => {}, pasteFiles: () => {} })

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="title-page">{t('trash')}</h1>
          <p className="mt-1 text-muted">{t('trashHint')}</p>
        </div>
        {aRows.length > 0 && <Button sKind="danger" disabled={bBusy} className="btn-icon shrink-0" onClick={() => act(aRows, 'purge')}><Icon sName="trash" /> {t('emptyShort')}</Button>}
      </div>
      {aItems?.length === 0 && <Empty sTitle={t('trashEmpty')} />}
      {aRows.length > 0 && (
        <>
          <TableTools vTable={vTable} sHint={t('searchTrash')} />
          <div className="card items in-trash">
            <div className="list-head">
              <PickAll nPicked={aPage.filter((v) => isPicked(v.sKey)).length} nAll={aPage.length} onAll={() => setMany(aPage, true)} onClear={() => setMany(aPage, false)} />
              <div className="cols">{aCols.map((c) => <ColHead key={c.sKey} vTable={vTable} sKey={c.sKey} />)}</div>
            </div>
            <ul>
              {aPage.map((v) => <TrashRow key={v.sKey} {...v} sFrom={from(v)} bBusy={bBusy} bPicked={isPicked(v.sKey)} bPicking={aPicked.length > 0} onPick={(b) => toggle(v.sKey, b)} onAct={(s) => act([v], s)} />)}
            </ul>
            {!aOut.length && <p className="none">{t('noResult')}</p>}
            <Pager {...vTable.vPager} />
          </div>
        </>
      )}
      {aPicked.length > 0 && (
        <SelectionBar nCount={aPicked.length} nAll={aOut.length} bBusy={bBusy} onAll={selectAll} onClear={clear} aActions={[
          { sIcon: 'restore', sLabel: t('restore'), onPick: () => act(aPicked, 'restore') },
          { sIcon: 'trash', sLabel: t('purge'), sKeys: 'Delete', bDanger: true, onPick: () => act(aPicked, 'purge') },
        ]} />
      )}
    </>
  )
}
