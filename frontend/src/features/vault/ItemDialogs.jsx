// =========================
// DIALOG BERKAS: folder baru, ubah nama & catatan, pindahkan
// =========================
import { useEffect, useState } from 'react'
import { apiFetch, apiPost, apiPut } from '../../shared/api.service.js'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { bulkSend } from './bulkApi.js'
import { useConflict } from './ConflictContext.jsx'
import { settleNames } from './sameName.js'
import { toRefs } from './useSelection.js'

export function NewFolderDialog({ iParent, sSpace, onClose, onDone }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [sName, setName] = useState('')
  const save = () => run(async () => {
    await apiPost('/vault/folders', { name: sName, parentId: iParent, space: sSpace })
    onDone()
  })
  return (
    <Modal sTitle={t('newFolder')} onClose={onClose}>
      <form onSubmit={(e) => (e.preventDefault(), save())} className="space-y-5">
        <Field sLabel={t('folderName')} autoFocus maxLength={120} value={sName} onChange={(e) => setName(e.target.value)} required />
        <Notice>{sError}</Notice>
        <Button type="submit" bBusy={bBusy} disabled={!sName.trim()} className="w-full">{t('create')}</Button>
      </form>
    </Modal>
  )
}

export function EditDialog({ vItem, bFolder, onClose, onDone }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const sExt = bFolder ? '' : `.${vItem.Ext}`
  const [sName, setName] = useState(bFolder ? vItem.Name : vItem.Name.slice(0, -sExt.length))
  const [sNote, setNote] = useState(vItem.Note)
  const [bSensitive, setSensitive] = useState(Boolean(vItem.Sensitive))
  const save = () => run(async () => {
    const vBody = { name: sName + sExt, note: sNote, ...(bFolder ? {} : { sensitive: bSensitive }) }
    await apiPut(`/vault/${bFolder ? 'folders' : 'files'}/${vItem.Id}`, vBody)
    onDone()
  })
  return (
    <Modal sTitle={t('edit')} onClose={onClose}>
      <form onSubmit={(e) => (e.preventDefault(), save())} className="space-y-5">
        <Field sLabel={t(bFolder ? 'folderName' : 'fileName')} autoFocus maxLength={bFolder ? 120 : 190} value={sName} onChange={(e) => setName(e.target.value)} required />
        <label className="block font-medium">
          {t('note')}
          <textarea className="field-input mt-1.5 font-normal" maxLength={2000} value={sNote} onChange={(e) => setNote(e.target.value)} />
        </label>
        {!bFolder && (
          <label className="check-row">
            <input type="checkbox" checked={bSensitive} onChange={(e) => setSensitive(e.target.checked)} />
            <span>
              <b className="block font-medium">{t('markSensitive')}</b>
              <span className="text-sm text-muted">{t('markSensitiveHint')}</span>
            </span>
          </label>
        )}
        <Notice>{sError}</Notice>
        <Button type="submit" bBusy={bBusy} disabled={!sName.trim()} className="w-full">{t('save')}</Button>
      </form>
    </Modal>
  )
}

// Susun daftar folder jadi pohon menjorok; folder yang dipindah dan isinya tidak ditampilkan
function flatten(pFolders, pShared, aSkip, pParent = null, pDepth = 1) {
  return pFolders
    .filter((v) => v.Shared === pShared && v.ParentId === pParent && !aSkip.includes(v.Id))
    .flatMap((v) => [{ ...v, nDepth: pDepth }, ...flatten(pFolders, pShared, aSkip, v.Id, pDepth + 1)])
}

// aRows: [{ vItem, bFolder }], satu atau banyak berkas
export function MoveDialog({ aRows, onClose, onDone }) {
  const { t } = usePrefs()
  const { bBusy, sError, run, runLoad } = useAction()
  const startAsk = useConflict()
  const [aFolders, setFolders] = useState(null)
  const [vPick, setPick] = useState(null) // { iFolder, bShared }
  useEffect(() => {
    runLoad(async () => setFolders(await apiFetch('/vault/tree')))
  }, [runLoad])

  const { vItem, bFolder } = aRows[0]
  const iNow = (bFolder ? vItem.ParentId : vItem.FolderId) ?? null
  const aSkip = aRows.filter((v) => v.bFolder).map((v) => v.vItem.Id)
  // Lokasi sekarang hanya dikunci bila semua berkas memang berada di sana (hasil pencarian bisa dari banyak folder)
  const bSame = aRows.every((v) => ((v.bFolder ? v.vItem.ParentId : v.vItem.FolderId) ?? null) === iNow && v.vItem.Shared === vItem.Shared)
  const move = () => run(async () => {
    const vTarget = { iFolder: vPick.iFolder, sSpace: vPick.bShared ? 'shared' : 'mine' }
    const aRefs = await settleNames(toRefs(aRows), vTarget, false, startAsk())
    onDone(await bulkSend('move', aRefs, { folderId: vTarget.iFolder, space: vTarget.sSpace }))
  })
  const row = (pId, pName, pShared, pDepth) => {
    const bHere = bSame && pId === iNow && pShared === vItem.Shared
    const bPicked = vPick && vPick.iFolder === pId && vPick.bShared === pShared
    return (
      <button key={`${pShared}${pId}`} type="button" disabled={bHere} aria-pressed={Boolean(bPicked)} style={{ paddingLeft: 12 + (pDepth * 20) }} onClick={() => setPick({ iFolder: pId, bShared: pShared })} className={`menu-item ${bPicked ? 'active' : ''}`}>
        <Icon sName={pDepth ? 'folder' : pShared ? 'users' : 'user'} />
        <span className="min-w-0 truncate">{pName}</span>
      </button>
    )
  }
  return (
    <Modal sTitle={aRows.length > 1 ? t('moveMany', { n: aRows.length }) : t('moveTo', { name: vItem.Name })} onClose={onClose}>
      <div className="tree">
        {aFolders && [false, true].flatMap((bShared) => [
          row(null, t(bShared ? 'titleShared' : 'titleMine'), bShared, 0),
          ...flatten(aFolders, bShared, aSkip).map((v) => row(v.Id, v.Name, bShared, Math.min(v.nDepth, 5))),
        ])}
      </div>
      <div className="mt-4 space-y-4">
        {vPick?.bShared && aRows.some((v) => !v.vItem.Shared) && <Notice sType="info">{t('moveShareWarn')}</Notice>}
        <Notice>{sError}</Notice>
        <Button bBusy={bBusy} disabled={!vPick} onClick={move} className="w-full">{t('moveHere')}</Button>
      </div>
    </Modal>
  )
}
