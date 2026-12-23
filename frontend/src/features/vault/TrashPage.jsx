// =========================
// SAMPAH: cari, filter, pilih banyak, pulihkan, hapus permanen (otomatis setelah 30 hari)
// Satu berkas: langsung seperti biasa. Lebih dari satu: dialog konfirmasi.
// =========================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { SelectionBar } from './ActionBars.jsx'
import { countKinds, matches, sNO_SORT, vNO_FILTER, vSORTS } from './browseRules.js'
import { bulkSend } from './bulkApi.js'
import Column from './Column.jsx'
import filterChips from './filterChips.js'
import { DateFields, KindPills, SizeSelect } from './FilterFields.jsx'
import PickAll from './PickAll.jsx'
import Toolbar from './Toolbar.jsx'
import TrashRow from './TrashRow.jsx'
import useSelection, { keyOf, toRefs } from './useSelection.js'
import useShortcuts from './useShortcuts.js'

export default function TrashPage() {
  const { t, sLang } = usePrefs()
  const { bBusy, sError, run, runLoad } = useAction()
  const [aItems, setItems] = useState(null)
  const [vFilter, setFilterAll] = useState(vNO_FILTER)
  const [sSort, setSort] = useState(sNO_SORT)
  const [sDone, setDone] = useState('')
  const [aIssues, setIssues] = useState([])
  const [vAsk, setAsk] = useState(null) // { sAction, aRows }
  const [bSure, setSure] = useState(false)
  const setFilter = useCallback((pChange) => setFilterAll((v) => ({ ...v, ...pChange })), [])

  // Tanggal di halaman ini = tanggal dihapus
  const load = useCallback(async () => setItems((await apiFetch('/vault/trash')).map((v) => ({ ...v, Updated: v.Trashed }))), [])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const [aAllFolders, aAllFiles] = useMemo(() => [false, true].map((b) => (aItems ?? []).filter((v) => (v.Type === 'FILE') === b)), [aItems])
  const vCounts = useMemo(() => countKinds(aAllFolders, aAllFiles), [aAllFolders, aAllFiles])
  const [aFolders, aFiles] = useMemo(
    () => [aAllFolders.filter((v) => matches(v, true, vFilter)), aAllFiles.filter((v) => matches(v, false, vFilter))].map((a) => a.sort(vSORTS[sSort])),
    [aAllFolders, aAllFiles, vFilter, sSort],
  )
  const { aPicked, isPicked, toggle, selectAll, clear } = useSelection(aFolders, aFiles)
  const nTotal = aFolders.length + aFiles.length
  useEffect(clear, [clear, vFilter])
  useEffect(() => setSure(false), [aPicked])

  const act = (pRows, pAction) => run(async () => {
    setDone('')
    setIssues([])
    setAsk(null)
    try {
      const v = await bulkSend(pAction, toRefs(pRows))
      setIssues(v.Errors)
      if (v.Done) setDone(pRows.length > 1 ? t(pAction === 'restore' ? 'restoredMany' : 'purgedMany', { n: v.Done }) : t(pAction === 'restore' ? 'restored' : 'purged'))
      clear()
    } finally {
      await load()
    }
  })
  const ask = (pAction) => setAsk({ sAction: pAction, aRows: aPicked })
  const pickRestore = () => (aPicked.length > 1 ? ask('restore') : act(aPicked, 'restore'))
  const pickPurge = () => (aPicked.length > 1 ? ask('purge') : bSure ? act(aPicked, 'purge') : setSure(true))

  useShortcuts({ selectAll, clear, remove: () => aPicked.length > 0 && ask('purge'), take: () => '', paste: () => {}, pasteFiles: () => {} })

  const vSort = { sSort, setSort }
  const vFields = { vFilter, setFilter }
  const vNames = { sortDate: t('trashNew'), sortDateOld: t('trashOld') }
  const row = (pItem, pFolder) => ({
    vItem: pItem, bFolder: pFolder, bBusy, bPicked: isPicked(keyOf(pItem, pFolder)), bPicking: aPicked.length > 0,
    onPick: (pRange) => toggle(keyOf(pItem, pFolder), pRange), onAct: (pAction) => act([{ vItem: pItem, bFolder: pFolder }], pAction),
  })

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="title-page laptop-only">{t('trash')}</h1>
          <p className="mt-1 text-muted">{t('trashHint')}</p>
        </div>
        {aItems?.length > 0 && <Button sKind="danger" disabled={bBusy} className="shrink-0" onClick={() => setAsk({ sAction: 'purge', aRows: [...aAllFolders.map((v) => ({ sKey: keyOf(v, true), vItem: v, bFolder: true })), ...aAllFiles.map((v) => ({ sKey: keyOf(v, false), vItem: v, bFolder: false }))] })}>{t('emptyTrash')}</Button>}
      </div>
      {aItems?.length > 0 && (
        <Toolbar {...vSort} sText={vFilter.name} setText={(s) => setFilter({ name: s })} sHint={t('searchTrash')} aChips={filterChips(vFilter, setFilter, t, sLang)} onReset={() => setFilter(vNO_FILTER)} aSorts={['sortDate', 'sortDateOld', 'sortName', 'sortNameDesc', 'sortSize', 'sortSizeSmall'].map((s) => [s, vNames[s] ?? t(s)])}>
          <KindPills {...vFields} vCounts={vCounts} />
          <div className="filter-fields">
            <DateFields {...vFields} sSince={t('trashSince')} />
            <SizeSelect {...vFields} />
          </div>
        </Toolbar>
      )}
      <div className="mt-4 space-y-3">
        <Notice>{sError || aIssues.join('. ')}</Notice>
        {sDone && <Notice sType="ok">{sDone}</Notice>}
      </div>
      {aItems?.length === 0 && <p className="py-10 text-center text-muted">{t('trashEmpty')}</p>}
      {aItems?.length > 0 && (
        <div className="card items in-trash">
          <div className="list-head">
            <PickAll nPicked={aPicked.length} nAll={nTotal} onAll={selectAll} onClear={clear} />
            <div className="cols">
              <Column sLabel={t('colName')} aSorts={['sortName', 'sortNameDesc']} {...vSort} bFiltered={Boolean(vFilter.name)} onOff={() => setFilter({ name: '' })}>
                <Field sLabel={t('nameHas')} value={vFilter.name} onChange={(e) => setFilter({ name: e.target.value })} />
              </Column>
              <Column sLabel={t('colTrashed')} aSorts={['sortDateOld', 'sortDate']} vNames={vNames} {...vSort} bFiltered={Boolean(vFilter.since || vFilter.until)} onOff={() => setFilter({ since: '', until: '' })}>
                <DateFields {...vFields} sSince={t('trashSince')} />
              </Column>
              <Column sLabel={t('size')} aSorts={['sortSizeSmall', 'sortSize']} {...vSort} bFiltered={Boolean(vFilter.size)} onOff={() => setFilter({ size: '' })}>
                <SizeSelect {...vFields} />
              </Column>
              <span className="col-plain">{t('colLeft')}</span>
            </div>
          </div>
          {nTotal > 0 ? (
            <ul>
              {aFolders.map((v) => <TrashRow key={`${v.Type}${v.Id}`} {...row(v, true)} />)}
              {aFiles.map((v) => <TrashRow key={`f${v.Id}`} {...row(v, false)} />)}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-muted">{t('noResult')}</p>
          )}
        </div>
      )}
      {aPicked.length > 0 && (
        <SelectionBar nCount={aPicked.length} nAll={nTotal} bBusy={bBusy} onAll={selectAll} onClear={clear} aActions={[
          { sIcon: 'restore', sLabel: t('restore'), onPick: pickRestore },
          { sIcon: 'trash', sLabel: t(bSure ? 'purgeSure' : 'purge'), sKeys: 'Delete', bDanger: true, onPick: pickPurge },
        ]} />
      )}
      {vAsk && (
        <Modal sTitle={t(vAsk.sAction === 'restore' ? 'restoreAsk' : 'purgeAsk', { n: vAsk.aRows.length })} onClose={() => setAsk(null)}>
          <p>{t(vAsk.sAction === 'restore' ? 'restoreText' : 'purgeText')}</p>
          <ul className="ask-list">
            {vAsk.aRows.slice(0, 5).map((v) => <li key={v.sKey} className="truncate">{v.vItem.Name}</li>)}
            {vAsk.aRows.length > 5 && <li className="text-muted">{t('andMore', { n: vAsk.aRows.length - 5 })}</li>}
          </ul>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button sKind="plain" onClick={() => setAsk(null)}>{t('cancel')}</Button>
            <Button sKind={vAsk.sAction === 'restore' ? 'primary' : 'danger'} bBusy={bBusy} onClick={() => act(vAsk.aRows, vAsk.sAction)}>{t(vAsk.sAction)}</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
