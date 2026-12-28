// =========================
// TAMBAH / UBAH GARANSI. Wajib: nama barang dan tanggal berakhir. File boleh menyusul.
// =========================
import { useEffect, useState } from 'react'
import { apiFetch, apiPost, apiPut } from '../../shared/api.service.js'
import Icon from '../../shared/Icon.jsx'
import IconButton from '../../shared/IconButton.jsx'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import { Button, Field, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import AddFiles from './AddFiles.jsx'
import CoverFields, { newCover } from './CoverFields.jsx'
import useWarrantyUpload from './useWarrantyUpload.js'
import { aDOC_TYPES, isMonth, isValidEnd } from './warrantyDates.js'

const nMAX_COVERS = 6
const fromCover = (v) => ({ sKey: v.Id, sId: v.Id, sLabel: v.Label, bMonth: isMonth(v.End), sEnd: v.End, aRemind: v.Remind })
const isReady = (v) => isValidEnd(v.sEnd) && isMonth(v.sEnd) === v.bMonth

export default function WarrantyDialog({ vItem, onClose, onSaved }) {
  const { t } = usePrefs()
  const toast = useToast()
  const { bBusy, sError, run } = useAction()
  const { accept, send, sWork } = useWarrantyUpload()
  const [vForm, setForm] = useState({ name: vItem?.Name ?? '', bought: vItem?.Bought ?? '', store: vItem?.Store ?? '', serial: vItem?.Serial ?? '', note: vItem?.Note ?? '', shared: vItem?.Shared ?? false })
  const [aCovers, setCovers] = useState(() => vItem?.Covers.map(fromCover) ?? [newCover()])
  const [aFiles, setFiles] = useState([])
  const [bMore, setMore] = useState(Boolean(vItem?.Store || vItem?.Serial || vItem?.Note))
  const [vPrefs, setPrefs] = useState(null)
  const bind = (s) => ({ value: vForm[s], onChange: (e) => setForm({ ...vForm, [s]: e.target.value }) })
  const bReady = Boolean(vForm.name.trim()) && aCovers.every(isReady)

  // Waktu bawaan dari matrix Notifikasi, untuk menjelaskan kapan akan diingatkan
  useEffect(() => {
    apiFetch('/account/notify').then((v) => setPrefs(Object.fromEntries(v.Kinds.filter((k) => k.Group === 'WARRANTY').map((k) => [k.Kind, k.On ? Object.keys(k.Slots).filter((s) => k.Slots[s].App || (v.Email && k.Slots[s].Email)) : []]))), () => {})
  }, [])

  const save = () => run(async () => {
    const vBody = { ...vForm, covers: aCovers.map((v) => ({ id: v.sId ?? '', label: aCovers.length > 1 ? v.sLabel : '', end: v.sEnd, remind: v.aRemind })) }
    const vNew = vItem ? await apiPut(`/warranties/${vItem.Id}`, vBody) : await apiPost('/warranties', vBody)
    if (aFiles.length) await send(vNew.Id, aFiles)
    toast.success(t(vItem ? 'saved' : 'warrantyAdded', { name: vNew.Name }))
    onSaved(vNew)
  })
  const close = () => !bBusy && onClose() // selama menyimpan dan mengunggah, dialog tidak bisa ditutup tanpa sengaja

  return (
    <Modal sTitle={t(vItem ? 'warrantyEdit' : 'warrantyAdd')} sClass="wide" onClose={close}>
      <form onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="space-y-5">
          <Field sLabel={t('itemName')} autoFocus={!vItem} maxLength={120} required {...bind('name')} />
          <div>
            <p className="font-medium">{t('receipts')}</p>
            <div className="receipt-box">
              {aFiles.map((v, i) => (
                <div key={`${v.file.name}${i}`} className="flex items-center gap-2.5">
                  <Icon sName="file" className="icon-sm text-muted" /><span className="min-w-0 flex-1 truncate">{v.file.name}</span>
                  <select className="doc-type" aria-label={t('docTypeOf', { name: v.file.name })} disabled={bBusy} value={v.sType} onChange={(e) => setFiles(aFiles.map((x, j) => (j === i ? { ...x, sType: e.target.value } : x)))}>
                    {aDOC_TYPES.map((s) => <option key={s} value={s}>{t(`doc${s}`)}</option>)}
                  </select>
                  <IconButton sIcon="close" sLabel={t('fileDrop', { name: v.file.name })} disabled={bBusy} onClick={() => setFiles(aFiles.filter((_, j) => j !== i))} />
                </div>
              ))}
              <p className="my-1.5 text-sm text-muted">{t(aFiles.length || vItem?.Files.length ? 'receiptsMore' : 'receiptsHint')}</p>
              <AddFiles bDisabled={bBusy} sTestId="warranty-files" onPick={(a, s) => setFiles([...aFiles, ...accept(a, s)])} />
            </div>
          </div>
          <Field sLabel={t('boughtOn')} sHint={vForm.bought ? undefined : t('boughtHint')} type="date" min="1990-01-01" max="2100-12-31" {...bind('bought')} />
          {aCovers.map((v, i) => (
            <CoverFields key={v.sKey} vCover={v} vPrefs={vPrefs} sBought={vForm.bought} bMany={aCovers.length > 1} onChange={(vNew) => setCovers(aCovers.map((x, j) => (j === i ? vNew : x)))} onRemove={() => setCovers(aCovers.filter((_, j) => j !== i))} />
          ))}
          {aCovers.length < nMAX_COVERS && <TextButton onClick={() => setCovers([...aCovers, newCover()])}>+ {t('coverAdd')}</TextButton>}
          {(!vItem || vItem.Mine) && (
            <div>
              <p className="font-medium">{t('belongs')}</p>
              <div className="seg mt-1.5" role="group" aria-label={t('belongs')}>
                {[[false, 'ownPrivate'], [true, 'ownShared']].map(([b, s]) => <button key={s} type="button" aria-pressed={vForm.shared === b} onClick={() => setForm({ ...vForm, shared: b })}>{t(s)}</button>)}
              </div>
              {vForm.shared && <p className="mt-1.5 text-sm text-muted">{t('ownSharedHint')}</p>}
            </div>
          )}
          {bMore ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field sLabel={t('store')} maxLength={100} {...bind('store')} />
              <Field sLabel={t('serial')} maxLength={100} {...bind('serial')} />
              <label className="block sm:col-span-2"><span className="font-medium">{t('note')}</span><textarea className="field-input mt-1.5 h-auto py-2.5" rows={3} maxLength={2000} {...bind('note')} /></label>
            </div>
          ) : <TextButton onClick={() => setMore(true)}>+ {t('moreDetails')}</TextButton>}
        </div>
        <div className="modal-foot">
          <Notice>{sError}</Notice>
          <Button type="submit" disabled={!bReady || bBusy}>{sWork || t(bBusy ? 'wait' : 'save')}</Button>
          {!bReady && <p className="text-center text-sm text-muted">{t('warrantyNeed')}</p>}
        </div>
      </form>
    </Modal>
  )
}
