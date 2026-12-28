// =========================
// SATU BARANG: semua garansinya, nota dan filenya, serta tindakan. QR di barang membuka halaman ini.
// =========================
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import BackTitle from '../../shared/BackTitle.jsx'
import { useConfirm } from '../../shared/Confirm.jsx'
import { formatBytes, formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { Button } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import QrDialog from '../vault/QrDialog.jsx'
import Thumb from '../vault/Thumb.jsx'
import { sACCEPT } from '../vault/uploadFiles.js'
import useWarrantyUpload from './useWarrantyUpload.js'
import WarrantyDialog from './WarrantyDialog.jsx'
import { formatEnd, leftText, slotLabel, toneOf } from './warrantyDates.js'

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
  const vPick = useRef(null)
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

  const add = (pFiles) => run(async () => {
    const aFiles = accept(pFiles)
    if (aFiles.length && (await send(v.Id, aFiles))) toast.success(t('saved'))
    await load()
  })
  const removeFile = async (pFile) => {
    if (await ask({ sTitle: t('fileRemoveAsk', { name: pFile.Name }), sBody: t('fileRemoveText'), sOk: t('purge'), bDanger: true })) run(async () => setItem(await apiPost(`/warranties/${v.Id}/files/${pFile.Id}/remove`)))
  }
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
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">{t('receipts')}</h2>
              <Button sKind="plain" className="btn-sm" disabled={bBusy} onClick={() => vPick.current.click()}>{sWork || t('addFile')}</Button>
              <input ref={vPick} type="file" multiple hidden accept={sACCEPT} data-testid="warranty-more" onChange={(e) => (add([...e.target.files]), (e.target.value = ''))} />
            </div>
            {!v.Files.length && <p className="mt-2 text-muted">{t('noReceiptLong')}</p>}
            {v.Files.length > 0 && (
              <ul className="share-files">
                {v.Files.map((f) => (
                  <li key={f.Id} className="item">
                    <Link to={`/view/${f.Id}`} className="share-row">
                      <Thumb vItem={f} />
                      <span className="min-w-0 flex-1"><span className="item-name">{f.Name}</span><span className="item-sub">{formatBytes(f.Size, sLang)}</span></span>
                    </Link>
                    <IconButton sIcon="trash" sLabel={`${t('purge')}: ${f.Name}`} disabled={bBusy} onClick={() => removeFile(f)} />
                  </li>
                ))}
              </ul>
            )}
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
