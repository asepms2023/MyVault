// =========================
// BERKAS SAYA / BERKAS BERSAMA / ISI FOLDER
// Pencarian mencari di semua folder, termasuk Berkas Bersama; filter menyaring daftar yang tampil.
// =========================
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatBytes } from '../../shared/format.js'
import BackTitle from '../../shared/BackTitle.jsx'
import Icon from '../../shared/Icon.jsx'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import SafeArt from '../../shared/SafeArt.jsx'
import Modal from '../../shared/Modal.jsx'
import { Button, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import ShareDialog from '../share/ShareDialog.jsx'
import { PasteBar, SelectionBar } from './ActionBars.jsx'
import { activeFilters } from './browseRules.js'
import { bulkSend } from './bulkApi.js'
import { useClipboard } from './ClipboardContext.jsx'
import { MoveDialog, NewFolderDialog } from './ItemDialogs.jsx'
import ItemRow, { sDRAG } from './ItemRow.jsx'
import ListHead from './ListHead.jsx'
import BrowseToolbar from './BrowseToolbar.jsx'
import { readDrop, readInput, sACCEPT } from './uploadFiles.js'
import { useUpload } from './UploadContext.jsx'
import { useConflict } from './ConflictContext.jsx'
import { settleNames } from './sameName.js'
import useDropZone from './useDropZone.js'
import useItemActions from './useItemActions.jsx'
import useListing from './useListing.js'
import useSelection, { keyOf, toRefs } from './useSelection.js'
import ViewToggle, { savedView } from './ViewToggle.jsx'
import useShortcuts from './useShortcuts.js'

export default function BrowsePage({ sSpace: sRoot }) {
  const { t, sLang } = usePrefs()
  const { iFolder: sFolder } = useParams()
  const iFolder = sFolder ? Number(sFolder) : null
  const { upload, nVersion } = useUpload()
  const { bBusy, sError, run, runLoad } = useAction()
  const { vClip, setClip } = useClipboard()
  const startAsk = useConflict()
  const { vData, load, bSearch, sQuery, sText, setText, vFilter, setFilter, sSort, setSort, vCounts, aFolders, aFiles } = useListing({ iFolder, sRoot, runLoad, nVersion })
  const [sView, setView] = useState(savedView)
  const [bNewFolder, setNewFolder] = useState(false)
  const [vUndo, setUndo] = useState(null)
  const [aIssues, setIssues] = useState([]) // sebagian berkas gagal diproses
  const [bMoving, setMoving] = useState(false)
  const [aSharing, setSharing] = useState(null)
  const [bConfirm, setConfirm] = useState(false)
  const vPickFiles = useRef(null)
  const vPickFolder = useRef(null)

  const bShared = vData?.Folder ? vData.Folder.Shared : sRoot === 'shared'
  const sSpace = bShared ? 'shared' : 'mine'
  const sHere = vData?.Folder?.Name ?? t(bShared ? 'titleShared' : 'titleMine')

  const bNarrowed = Boolean(sQuery) || activeFilters(vFilter).length > 0
  const nTotal = aFolders.length + aFiles.length

  useEffect(() => {
    setUndo(null)
    setIssues([])
  }, [iFolder, sRoot])

  const { aPicked, isPicked, toggle, selectAll, clear } = useSelection(aFolders, aFiles)
  useEffect(clear, [clear, iFolder, sRoot, sQuery, vFilter])

  // =========================
  // TINDAKAN (satu atau banyak berkas)
  // =========================
  const after = async (pResult) => {
    setIssues(pResult?.Errors ?? [])
    clear()
    await load()
  }
  const trashRows = (pRows) => pRows.length && run(async () => {
    const aRefs = toRefs(pRows)
    const vResult = await bulkSend('trash', aRefs)
    setUndo({ sText: pRows.length > 1 ? t('trashedMany', { n: vResult.Done }) : t('trashed', { name: pRows[0].vItem.Name }), aRefs })
    await after(vResult)
  })
  const undo = () => run(async () => {
    const vResult = await bulkSend('restore', vUndo.aRefs)
    setUndo(null)
    await after(vResult)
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
    setConfirm(false)
    const vResult = await place(vClip.aRefs, iFolder, !vClip.bCut)
    if (vClip.bCut) setClip(null)
    await after(vResult)
  })
  function paste() {
    if (!vClip || bSearch || bBusy) return
    if (bShared && vClip.bPrivate) setConfirm(true) // isi pribadi akan terlihat akun lain
    else doPaste()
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

  if (sError && !vData)
    return (
      <div className="card empty">
        <h1 className="text-xl font-semibold">{sError}</h1>
        <p className="mt-1 text-muted">{t('notFoundHint')}</p>
        <Link to="/" className="link">{t('toFiles')}</Link>
      </div>
    )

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
          {vUp ? <BackTitle sTo={vUp.sTo} sToName={vUp.sName} vDrop={vCrumbDrop(vUp.vFolder)}>{sHere}</BackTitle> : <h1 className={`title-page break-words ${iFolder ? '' : 'laptop-only'}`}>{sHere}</h1>}
          {nTotal > 0 && <p className="text-muted tabular-nums">{t('nItems', { n: nTotal })}{aFiles.length > 0 && `, ${formatBytes(aFiles.reduce((n, v) => n + v.Size, 0), sLang)}`}</p>}
          {bShared && !iFolder && <p className="text-muted">{t('sharedHint')}</p>}
          {vData?.Folder?.Note && <p className="mt-1 whitespace-pre-line text-muted">{vData.Folder.Note}</p>}
        </div>
        <PopMenu
          sClass="add"
          fnButton={(vProps) => (
            <Button {...vProps} className="flex items-center gap-2">
              <Icon sName="plus" /> {t('add')}
            </Button>
          )}
          aItems={[
            { sIcon: 'upload', sLabel: t('uploadFile'), onPick: () => vPickFiles.current.click() },
            { sIcon: 'upload', sLabel: t('uploadFolder'), onPick: () => vPickFolder.current.click(), sClass: 'laptop-only' },
            { sIcon: 'folder', sLabel: t('newFolder'), onPick: () => setNewFolder(true) },
          ]}
        />
        <input ref={vPickFiles} type="file" multiple hidden accept={sACCEPT} data-testid="pick-files" onChange={(e) => (send(readInput(e.target.files)), (e.target.value = ''))} />
        <input ref={vPickFolder} type="file" hidden webkitdirectory="" data-testid="pick-folder" onChange={(e) => (send(readInput(e.target.files)), (e.target.value = ''))} />
      </div>

      <BrowseToolbar {...{ sText, setText, vFilter, setFilter, sSort, setSort, vCounts }} vEnd={<ViewToggle {...{ sView, setView }} />} />

      <div className="mt-4 space-y-3">
        <Notice>{sError || aIssues.join('. ')}</Notice>
        {vUndo && (
          <div role="status" className="notice flex items-center justify-between gap-4">
            <span className="min-w-0 break-words">{vUndo.sText}</span>
            <TextButton onClick={undo}>{t('undo')}</TextButton>
          </div>
        )}
      </div>

      {vData?.Partial && <p className="mt-4 text-muted">{t('partial')}</p>}
      {vData && (nTotal > 0 || bNarrowed) && (
        <div className={`card items ${sView === 'GRID' ? 'as-grid' : ''}`}>
          <ListHead {...{ sSort, setSort, vFilter, setFilter }} nPicked={aPicked.length} nAll={nTotal} onAll={selectAll} onClear={clear} />
          {nTotal > 0 && (
            <ul>
              {aFolders.map((v) => <ItemRow key={`d${v.Id}`} {...row(v, true)} />)}
              {aFiles.map((v) => <ItemRow key={`f${v.Id}`} {...row(v, false)} />)}
            </ul>
          )}
          {nTotal === 0 && <p className="px-4 py-10 text-center text-muted">{t('noResult')}</p>}
        </div>
      )}
      {vData && !nTotal && !bNarrowed && (
        <div className="card empty">
          <SafeArt />
          <p className="mt-6 text-xl font-semibold">{t(iFolder ? 'emptyFolder' : 'empty')}</p>
          <p className="mt-1 max-w-sm text-muted">{t('emptyNote')}</p>
        </div>
      )}

      {bDrop && <div className="drop-cover"><p>{t('dropHere', { name: sHere })}</p></div>}
      {bNewFolder && <NewFolderDialog iParent={iFolder} sSpace={sSpace} onClose={() => setNewFolder(false)} onDone={() => (setNewFolder(false), runLoad(load))} />}
      {vDialog}
      {aSharing && <ShareDialog aRefs={aSharing} onClose={() => (setSharing(null), clear())} />}
      {bMoving && <MoveDialog aRows={aPicked} onClose={() => setMoving(false)} onDone={(v) => (setMoving(false), runLoad(() => after(v)))} />}
      {bConfirm && (
        <Modal sTitle={t('pasteTitle')} onClose={() => setConfirm(false)}>
          <p>{t('moveShareWarn')}</p>
          <Button className="mt-5 w-full" bBusy={bBusy} onClick={doPaste}>{t('pasteHere')}</Button>
        </Modal>
      )}
      {aPicked.length > 0 && (
        <SelectionBar nCount={aPicked.length} nAll={nTotal} bBusy={bBusy} onAll={selectAll} onClear={clear} aActions={[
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
