// =========================
// SATU BARANG: semua garansinya, filenya menurut jenis, serta tindakan. QR di barang membuka halaman ini.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch, apiPost, apiPut } from '../../shared/api.service.js'
import BackTitle from '../../shared/BackTitle.jsx'
import { useConfirm } from '../../shared/Confirm.jsx'
import { formatBytes, formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import useAction from '../../shared/useAction.js'
import QrDialog from '../vault/QrDialog.jsx'
import Thumb from '../vault/Thumb.jsx'
import AddFiles from './AddFiles.jsx'
import useWarrantyUpload from './useWarrantyUpload.js'
import WarrantyDialog from './WarrantyDialog.jsx'
import { aDOC_TYPES, formatEnd, leftText, slotLabel, toneOf } from './warrantyDates.js'

export default function WarrantyDetail() {
  const { t, sLang } = usePrefs()
  const { iId } = useParams()
  const vNavigate = useNavigate()
  const toast = useToast()
  const ask = useConfirm()
  const { bBusy, sError, run, runLoad } = useAction()
  const { accept, send, sWork } = useWarrantyUpload()
  const [v, setItem] = useState(null)
  const [sOpen, setOpen] = useState('')
  useErrorToast(v ? sError : '')
  useMenuPlace('/warranty', Boolean(sError && !v))
  const load = useCallback(async () => setItem(await apiFetch(`/warranties/${iId}`)), [iId])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  if (!v)
    return sError ? (
      <div className="card empty">
        <h1 className="text-xl font-semibold">{sError}</h1>
        <Link to="/warranty" className="link">{t('warranties')}</Link>
      </div>
    ) : null

  const add = (pFiles, pType) => run(async () => {
    const aFiles = accept(pFiles, pType)
    if (aFiles.length && (await send(v.Id, aFiles))) toast.success(t('saved'))
    await load()
  })
  const setType = (pFile, pType) => run(async () => setItem(await apiPut(`/warranties/${v.Id}/files/${pFile.Id}`, { docType: pType })))
  const removeFile = (pFile) => run(async () => {
    setItem(await apiPost(`/warranties/${v.Id}/files/${pFile.Id}/remove`))
    toast.success(t('trashed', { name: pFile.Name }), { sLabel: t('undo'), onPick: () => run(async () => (await apiPost('/vault/trash/restore', { kind: 'FILE', id: pFile.Id }), await load())) })
  })
  const trash = () => run(async () => {
    await apiPost('/vault/trash', { kind: 'WARRANTY', id: v.Id })
    toast.success(t('trashed', { name: v.Name }))
    vNavigate('/warranty', { replace: true })
  })
  const aFacts = [['boughtOn', v.Bought && formatDate(`${v.Bought}T00:00`, sLang)], ['store', v.Store], ['serial', v.Serial], ['belongs', v.Shared ? `${t('ownShared')} (${v.Owner})` : t('ownPrivate')]].filter(([, s]) => s)
  return (
    <>
      <BackTitle sTo="/warranty" sToName={t('warranties')}>{v.Name}</BackTitle>
      <div className="file-view">
        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="font-semibold">{t('warranties')}</h2>
            <ul className="cover-list">
              {v.Covers.map((c) => (
                <li key={c.Id}>
                  <span className="min-w-0 flex-1">
                    {c.Label && <b className="block font-semibold wrap-anywhere">{c.Label}</b>}
                    <span className="block">{t('endsShort', { d: formatEnd(c.End, sLang) })}</span>
                    <small className="block text-muted">{c.Next ? t('nextRemind', { d: formatDate(`${c.Next.Day}T00:00`, sLang), s: slotLabel(c.Next.Slot, t, c.Next.Month) }) : t('noRemind')}</small>
                  </span>
                  <span className={`pill ${toneOf(c)}`}>{leftText(c, t)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="mb-2.5 font-semibold">{t('receipts')} {v.Files.length > 0 && <span className="chip-count">({v.Files.length})</span>}</h2>
            <AddFiles bDisabled={bBusy} sTestId="warranty-more" onPick={add} />
            {sWork && <p role="status" className="mt-2.5 text-sm text-muted">{sWork}</p>}
            {!v.Files.some((f) => f.DocType === 'RECEIPT') && <p className="mt-2.5 text-sm text-muted">{t('noReceiptLong')}</p>}
            {aDOC_TYPES.map((s) => [s, v.Files.filter((f) => f.DocType === s)]).filter(([, a]) => a.length).map(([s, aFiles]) => (
              <div key={s} className="mt-5">
                <h3 className="sheet-label">{t(`doc${s}`)} <span className="chip-count">({aFiles.length})</span></h3>
                <ul className="share-files">
                  {aFiles.map((f) => (
                    <li key={f.Id} className="item">
                      <Link to={`/view/${f.Id}`} className="share-row">
                        <Thumb vItem={f} />
                        <span className="min-w-0 flex-1"><span className="item-name">{f.Name}</span><span className="item-sub">{formatBytes(f.Size, sLang)}</span></span>
                      </Link>
                      <PopMenu
                        fnButton={(vProps) => <IconButton sIcon="more" sLabel={`${t('options')}: ${f.Name}`} disabled={bBusy} {...vProps} />}
                        aItems={[
                          ...aDOC_TYPES.map((sNew) => ({ sLabel: t(`doc${sNew}`), bChecked: sNew === s, onPick: () => sNew !== s && setType(f, sNew) })),
                          { sIcon: 'trash', sLabel: t('toTrash'), bDanger: true, onPick: () => removeFile(f) },
                        ]}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </div>
        <aside className="space-y-4">
          <div className="card p-2">
            <button type="button" className="menu-item" onClick={() => setOpen('edit')}><Icon sName="edit" /> {t('warrantyEdit')}</button>
            <button type="button" className="menu-item" onClick={() => setOpen('qr')}><Icon sName="qr" /> {t('qrLink')}</button>
            <button type="button" disabled={bBusy} className="menu-item danger" onClick={trash}><Icon sName="trash" /> {t('toTrash')}</button>
          </div>
          <dl className="card facts">
            {aFacts.map(([s, sText]) => <div key={s}><dt>{t(s)}</dt><dd>{sText}</dd></div>)}
            {v.Note && <div className="block"><dt>{t('note')}</dt><dd className="whitespace-pre-line">{v.Note}</dd></div>}
          </dl>
        </aside>
      </div>
      {sOpen === 'edit' && <WarrantyDialog vItem={v} onClose={() => setOpen('')} onSaved={() => (setOpen(''), runLoad(load))} />}
      {sOpen === 'qr' && <QrDialog vItem={v} onClose={() => setOpen('')} />}
    </>
  )
}
