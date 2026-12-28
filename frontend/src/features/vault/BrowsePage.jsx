// =========================
// BERKAS SAYA / BERKAS BERSAMA / ISI FOLDER
// Pencarian mencari di semua folder, termasuk Berkas Bersama; filter menyaring daftar yang tampil.
// =========================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import BackTitle from '../../shared/BackTitle.jsx'
import { useConfirm } from '../../shared/Confirm.jsx'
import { formatBytes } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import Modal from '../../shared/Modal.jsx'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { readLocal, writeLocal } from '../../shared/storage.js'
import ColHead from '../../shared/table/ColHead.jsx'
import Pager from '../../shared/table/Pager.jsx'
import TableTools, { FilterButton } from '../../shared/table/TableTools.jsx'
import useTable from '../../shared/table/useTable.js'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { Button } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import ShareDialog from '../share/ShareDialog.jsx'
import { PasteBar, SelectionBar } from './ActionBars.jsx'
import { bulkSend, leftLinks } from './bulkApi.js'
import { useClipboard } from './ClipboardContext.jsx'
import { useConflict } from './ConflictContext.jsx'
import Empty from './Empty.jsx'
import { colDate, colKind, colName, colSafety, colSize, groupFolders } from './fileColumns.js'
import { MoveDialog, NewFolderDialog } from './ItemDialogs.jsx'
import ItemRow, { sDRAG } from './ItemRow.jsx'
import PickAll from './PickAll.jsx'
import { settleNames } from './sameName.js'
import { useUpload } from './UploadContext.jsx'
import { readDrop, readInput, sACCEPT } from './uploadFiles.js'
import useDropZone from './useDropZone.js'
import useItemActions from './useItemActions.jsx'
import useListing from './useListing.js'
import useSelection, { keyOf, toRefs } from './useSelection.js'
import useShortcuts from './useShortcuts.js'
import ViewToggle, { savedView } from './ViewToggle.jsx'

// Urutan pilihan sebelumnya (disimpan di perangkat) tetap dipakai sebagai urutan awal
const vOLD_SORT = { sortDate: ['date', 'desc'], sortDateOld: ['date', 'asc'], sortName: ['name', 'asc'], sortNameDesc: ['name', 'desc'], sortSize: ['size', 'desc'], sortSizeSmall: ['size', 'asc'] }
function firstSort() {
  const [sKey, sDir] = vOLD_SORT[readLocal('MYV_SORT')] ?? []
  return sKey ? { sKey, sDir } : null
}

export default function BrowsePage({ sSpace: sRoot }) {
  const { t, sLang } = usePrefs()
  const { iFolder: sFolder } = useParams()
  const iFolder = sFolder ? Number(sFolder) : null
  const { upload, nVersion } = useUpload()
  const { bBusy, sError, run, runLoad } = useAction()
  const toast = useToast()
  const ask = useConfirm()
  const vNavigate = useNavigate()
  const { state: vRoute, pathname: sPath } = useLocation()
  const { vClip, setClip } = useClipboard()
  const startAsk = useConflict()
  const { vData, load, bSearch, sQuery, sText, setText, bAll, setAll, aRows, sPlace } = useListing({ iFolder, sRoot, runLoad, nVersion })
  const aCols = useMemo(() => [colName(t), colKind(t), colSize(t), colDate(t, t('updated')), colSafety(t)], [t])
  const vTable = useTable(aRows, aCols, `berkas:${sPlace}`, { fnGroup: groupFolders, vSortFirst: firstSort() })
  const { aOut, aPage } = vTable
  const [sView, setView] = useState(savedView)
  const [bNewFolder, setNewFolder] = useState(false)
  const [bMoving, setMoving] = useState(false)
  const [aSharing, setSharing] = useState(null)
  const [bAdding, setAdding] = useState(false) // HP: pilihan dari tombol tambah di menu bawah
  const vPickFiles = useRef(null)
  const vPickFolder = useRef(null)

  const bShared = vData?.Folder ? vData.Folder.Shared : sRoot === 'shared'
  const sSpace = bShared ? 'shared' : 'mine'
  const sHere = vData?.Folder?.Name ?? t(bShared ? 'titleShared' : 'titleMine')

  const bGrid = sView === 'GRID'
  const aShown = bGrid ? aOut : aPage // tampilan kotak menampilkan semuanya
  useErrorToast(vData ? sError : '')
  useMenuPlace(vData ? (bShared ? '/shared' : '/') : null)

  // Urutan terakhir diingat di perangkat untuk folder yang belum pernah dibuka
  const { vSort } = vTable.vF
  useEffect(() => {
    const s = Object.keys(vOLD_SORT).find((k) => vOLD_SORT[k][0] === vSort?.sKey && vOLD_SORT[k][1] === vSort?.sDir)
    writeLocal('MYV_SORT', s ?? 'sortNone')
  }, [vSort])

  useEffect(() => {
    const open = () => setAdding(true)
    window.addEventListener('add-files', open)
    return () => window.removeEventListener('add-files', open)
  }, [])
  useEffect(() => {
    if (!vRoute?.bAdd) return
    setAdding(true)
    vNavigate(sPath, { replace: true, state: null })
  }, [vRoute, vNavigate, sPath])

  const { aPicked, isPicked, toggle, selectAll, setMany, clear } = useSelection(aOut)
  useEffect(clear, [clear, sPlace, sQuery, vTable.vF.vCols])

  // =========================
  // TINDAKAN (satu atau banyak berkas)
  // =========================
  const after = async (pResult) => {
    if (pResult?.Errors?.length) toast.error(pResult.Errors.join('. '))
    clear()
    await load()
  }
  const trashRows = (pRows) => pRows.length && run(async () => {
    const aRefs = toRefs(pRows)
    const vResult = await bulkSend('trash', aRefs)
    if (vResult.Done) toast.success((pRows.length > 1 ? t('trashedMany', { n: vResult.Done }) : t('trashed', { name: pRows[0].vItem.Name })) + leftLinks(vResult.Links, t), { sLabel: t('undo'), onPick: () => undo(aRefs) })
    await after(vResult)
  })
  const undo = (pRefs) => run(async () => {
    await after(await bulkSend('restore', pRefs))
    toast.success(t('restored'))
  })
  // Tanya dulu bila nama sudah ada di tujuan, lalu kirim yang tidak dilewati
  const place = async (pRefs, piTarget, pCopy) => bulkSend(pCopy ? 'copy' : 'move', await settleNames(pRefs, { iFolder: piTarget, sSpace }, pCopy, startAsk()), { folderId: piTarget, space: sSpace })
  const moveTo = (pRefs, pFolder) => run(async () => after(await place(pRefs, pFolder?.Id ?? null, false)))

  function take(pRows, pCut) {
    if (!pRows.length) return ''
    setClip({ bCut: pCut, aRefs: toRefs(pRows), aItems: pRows.map((v) => keyOf(v.vItem, v.bFolder)), bPrivate: pRows.some((v) => !v.vItem.Shared) })
    clear()
    return pRows.map((v) => v.vItem.Name).join('\n')
  }
  const doPaste = () => run(async () => {
    const vResult = await place(vClip.aRefs, iFolder, !vClip.bCut)
    if (vClip.bCut) setClip(null)
    await after(vResult)
  })
  async function paste() {
    if (!vClip || bSearch || bBusy) return
    // Isi pribadi akan terlihat akun lain
    if (bShared && vClip.bPrivate && !(await ask({ sTitle: t('pasteTitle'), sBody: t('moveShareWarn'), sOk: t('pasteHere') }))) return
    doPaste()
  }

  const { act: actOne, vDialog } = useItemActions({
    onTrash: (pItem, pFolder) => trashRows([{ vItem: pItem, bFolder: pFolder }]),
    onChanged: (pResult) => runLoad(() => after(pResult)),
  })
  const act = (pName, pItem, pFolder) => (pName === 'share' ? setSharing(toRefs([{ vItem: pItem, bFolder: pFolder }])) : pName === 'copy' ? take([{ vItem: pItem, bFolder: pFolder }], false) : actOne(pName, pItem, pFolder))
  const send = (pItems) => upload(pItems, { iFolder, sSpace })
  const bDrop = useDropZone(async (vTransfer) => send(await readDrop(vTransfer)))

  useShortcuts({
    selectAll,
    clear: () => (aPicked.length ? clear() : setClip(null)),
    remove: () => trashRows(aPicked),
    take: (pCut) => take(aPicked, pCut),
    paste,
    pasteFiles: (pFiles) => {
      // Tangkapan layar selalu bernama "image.png": diberi nama tanggal supaya bisa dibedakan
      const sNow = new Date().toLocaleString('sv-SE').replace(/:/g, '.')
      send(pFiles.map((f) => ({ file: f.name === 'image.png' ? new File([f], `${t('pastedName', { t: sNow })}.png`, { type: f.type }) : f, aPath: [] })))
    },
  })

  const row = (pItem, pFolder) => {
    const sKey = keyOf(pItem, pFolder)
    const bPicked = isPicked(sKey)
    return {
      vItem: pItem,
      bFolder: pFolder,
      bPicked,
      bPicking: aPicked.length > 0,
      bFaded: Boolean(vClip?.bCut && vClip.aItems.includes(sKey)),
      onPick: (pRange) => toggle(sKey, pRange),
      getDrag: () => toRefs(bPicked ? aPicked : [{ vItem: pItem, bFolder: pFolder }]), // menyeret satu yang terpilih = menyeret semua yang terpilih
      onAction: act,
      onDropItems: moveTo,
    }
  }
  const vCrumbDrop = (pFolder) => ({
    onDragOver: (e) => e.dataTransfer.types.includes(sDRAG) && e.preventDefault(),
    onDrop: (e) => {
      const sData = e.dataTransfer.getData(sDRAG)
      if (!sData) return
      e.preventDefault()
      moveTo(JSON.parse(sData), pFolder)
    },
  })

  // Satu tingkat di atas folder ini
  const vParent = vData?.Path?.length > 1 ? vData.Path[vData.Path.length - 2] : null
  const vUp = vData?.Path?.length > 0 && (vParent
    ? { sTo: `/folder/${vParent.Id}`, sName: vParent.Name, vFolder: vParent }
    : { sTo: bShared ? '/shared' : '/', sName: t(bShared ? 'titleShared' : 'titleMine'), vFolder: null })

  const aAdd = [
    { sIcon: 'upload', sLabel: t('uploadFile'), onPick: () => vPickFiles.current.click() },
    { sIcon: 'upload', sLabel: t('uploadFolder'), onPick: () => vPickFolder.current.click(), sClass: 'laptop-only' },
    { sIcon: 'folder', sLabel: t('newFolder'), onPick: () => setNewFolder(true) },
  ]
  const nFiles = aRows.filter((v) => !v.bFolder).length
  const count = useCallback((pRows) => [
    pRows.some((v) => v.bFolder) && t('nFolders', { n: pRows.filter((v) => v.bFolder).length }),
    pRows.some((v) => !v.bFolder) && t('nFiles', { n: pRows.filter((v) => !v.bFolder).length }),
  ].filter(Boolean).join(', '), [t])
  const vAllBox = <label className="check-row"><input type="checkbox" checked={bAll} onChange={(e) => setAll(e.target.checked)} />{t('allFolders')}</label>

  if (sError && !vData) return <Lost sError={sError} sRoot={sRoot === 'shared' ? '/shared' : '/'} />

  return (
    <>
      <div className={`page-head ${vUp ? 'deep' : ''}`}>
        <div className="min-w-0">
          {vData?.Path?.length > 0 && (
            <nav aria-label={t('where')} className="crumbs">
              <Link to={bShared ? '/shared' : '/'} {...vCrumbDrop(null)}>{t(bShared ? 'titleShared' : 'titleMine')}</Link>
              {vData.Path.slice(0, -1).map((v) => (
                <span key={v.Id}>
                  <Icon sName="right" className="icon-sm" />
                  <Link to={`/folder/${v.Id}`} {...vCrumbDrop(v)}>{v.Name}</Link>
                </span>
              ))}
            </nav>
          )}
          {vUp ? <BackTitle sTo={vUp.sTo} sToName={vUp.sName} vDrop={vCrumbDrop(vUp.vFolder)}>{sHere}</BackTitle> : <h1 className="title-page wrap-anywhere">{bSearch ? t('searchTitle') : sHere}</h1>}
          {aRows.length > 0 && <p className="text-muted tabular-nums">{count(aRows)}{nFiles > 0 && <span className="laptop-only-inline">, {formatBytes(aRows.reduce((n, v) => n + (v.bFolder ? 0 : v.vItem.Size), 0), sLang)}</span>}</p>}
          {bShared && !iFolder && <p className="text-muted">{t('sharedHint')}</p>}
          {vData?.Folder?.Note && <p className="mt-1 whitespace-pre-line text-muted">{vData.Folder.Note}</p>}
        </div>
        <div className="head-tools">
          <ViewToggle {...{ sView, setView }} />
          {bGrid && <FilterButton vTable={vTable} className="laptop-only">{vAllBox}</FilterButton>}
          <PopMenu sClass="add laptop-only" aItems={aAdd} fnButton={(vProps) => <Button {...vProps} className="btn-icon"><Icon sName="plus" /> {t('add')}</Button>} />
        </div>
        <input ref={vPickFiles} type="file" multiple hidden accept={sACCEPT} data-testid="pick-files" onChange={(e) => (send(readInput(e.target.files)), (e.target.value = ''))} />
        <input ref={vPickFolder} type="file" hidden webkitdirectory="" data-testid="pick-folder" onChange={(e) => (send(readInput(e.target.files)), (e.target.value = ''))} />
      </div>

      <TableTools vTable={vTable} vSearch={{ sText, setText }} sHint={t('searchHint')} vExtra={vAllBox} vChips={bAll && <button type="button" className="applied-chip" onClick={() => setAll(false)}>{t('allFoldersShort')} <Icon sName="close" className="icon-xs" /></button>} />
      {vData?.Partial && <p className="mt-3 text-muted">{t('partial')}</p>}

      {vData && aRows.length > 0 && (
        <div className={`items ${bGrid ? 'as-grid' : 'card'}`}>
          <div className="list-head">
            <PickAll nPicked={aShown.filter((v) => isPicked(v.sKey)).length} nAll={aShown.length} onAll={() => setMany(aShown, true)} onClear={() => setMany(aShown, false)} />
            <div className="cols">{aCols.map((c) => <ColHead key={c.sKey} vTable={vTable} sKey={c.sKey} />)}</div>
          </div>
          {[true, false].map((b) => {
            const aPart = aShown.filter((v) => v.bFolder === b)
            return aPart.length > 0 && (
              <section key={b}>
                <h2 className="grid-label">{t(b ? 'folder' : 'file')}</h2>
                <ul>{aPart.map((v) => <ItemRow key={v.sKey} {...row(v.vItem, v.bFolder)} />)}</ul>
              </section>
            )
          })}
          {!aOut.length && <p className="none">{t('noResult')}</p>}
          {!bGrid && <Pager {...vTable.vPager} />}
        </div>
      )}
      {vData && !aRows.length && (bSearch ? <p className="card none mt-4">{t('noResult')}</p> : <Empty sTitle={t(iFolder ? 'emptyFolder' : 'empty')} sNote={t('emptyNote')} />)}

      {bDrop && <div className="drop-cover"><p>{t('dropHere', { name: sHere })}</p></div>}
      {bAdding && (
        <Modal sTitle={t('addTo', { name: sHere })} sClass="sheet-box" onClose={() => setAdding(false)}>
          {aAdd.map((v) => <button key={v.sLabel} type="button" className={`menu-item ${v.sClass ?? ''}`} onClick={() => (setAdding(false), v.onPick())}><Icon sName={v.sIcon} /> {v.sLabel}</button>)}
        </Modal>
      )}
      {bNewFolder && <NewFolderDialog iParent={iFolder} sSpace={sSpace} onClose={() => setNewFolder(false)} onDone={() => (setNewFolder(false), runLoad(load))} />}
      {vDialog}
      {aSharing && <ShareDialog aRefs={aSharing} onClose={() => (setSharing(null), clear())} />}
      {bMoving && <MoveDialog aRows={aPicked} onClose={() => setMoving(false)} onDone={(v) => (setMoving(false), runLoad(() => after(v)))} />}
      {aPicked.length > 0 && (
        <SelectionBar nCount={aPicked.length} nAll={aOut.length} bBusy={bBusy} onAll={selectAll} onClear={clear} aActions={[
          { sIcon: 'share', sLabel: t('share'), onPick: () => setSharing(toRefs(aPicked)) },
          { sIcon: 'copy', sLabel: t('copy'), sKeys: 'Ctrl+C', onPick: () => take(aPicked, false) },
          { sIcon: 'move', sLabel: t('move'), sKeys: 'Ctrl+X, Ctrl+V', onPick: () => setMoving(true) },
          { sIcon: 'trash', sLabel: t('toTrash'), sKeys: 'Delete', bDanger: true, onPick: () => trashRows(aPicked) },
        ]} />
      )}
      {!aPicked.length && vClip && !bSearch && <PasteBar vClip={vClip} bBusy={bBusy} onPaste={paste} onCancel={() => setClip(null)} />}
    </>
  )
}

// Folder sudah dihapus atau milik orang lain: jangan dibuka lagi dari menu
function Lost({ sError, sRoot }) {
  const { t } = usePrefs()
  useMenuPlace(sRoot, true)
  return (
    <div className="card empty">
      <h1 className="text-xl font-semibold">{sError}</h1>
      <p className="mt-1 text-muted">{t('notFoundHint')}</p>
      <Link to="/" className="link">{t('toFiles')}</Link>
    </div>
  )
}
