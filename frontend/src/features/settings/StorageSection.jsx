// =========================
// PENYIMPANAN: ringkasan, rincian isi file (B2) dan data aplikasi (MongoDB)
// Status "Terhubung" berasal dari pengecekan sungguhan setiap halaman dibuka.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { formatBytes } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { bulkSend } from '../vault/bulkApi.js'
import BackupCard from './BackupCard.jsx'
import Ring from './Ring.jsx'

function Status({ bOnline }) {
  const { t } = usePrefs()
  const sKey = bOnline === null ? 'checkingNow' : bOnline ? 'online' : 'offline'
  return <span className={`status ${sKey}`}>{t(sKey)}</span>
}

// aParts: { sLabel, sSub, nSize, sTone }
function StoreCard({ sIcon, sTitle, sAt, vUse, aParts, bOnline, children }) {
  const { t, sLang } = usePrefs()
  const size = (n) => formatBytes(n, sLang)
  const sPct = `${vUse.Pct.toLocaleString(sLang === 'EN' ? 'en-GB' : 'id-ID', { maximumFractionDigits: 2 })}%`
  return (
    <section aria-label={sTitle} className="card store">
      <div className="store-head">
        <span className="store-icon"><Icon sName={sIcon} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{sTitle}</h3>
          <p className="text-sm text-muted">{sAt}</p>
        </div>
        <Status bOnline={bOnline} />
      </div>
      <div className="store-body">
        <Ring sLabel={sPct} nLimit={vUse.Limit} aParts={aParts} />
        <dl className="legend">
          {aParts.map((v) => (
            <div key={v.sLabel}>
              <dt><span className={`dot ${v.sTone}`} /><span>{v.sLabel}{v.sSub && <small>{v.sSub}</small>}</span></dt>
              <dd>{size(v.nSize)}</dd>
            </div>
          ))}
          <div>
            <dt><span className="dot free" />{t('freeSpace')}</dt>
            <dd>{size(Math.max(vUse.Limit - vUse.Used, 0))}</dd>
          </div>
        </dl>
      </div>
      {children}
    </section>
  )
}

export default function StorageSection() {
  const { t, sLang } = usePrefs()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vUse, setUse] = useState(null)
  const [bOnline, setOnline] = useState(null) // null = sedang dicek
  const [bAsk, setAsk] = useState(false)
  const [sDone, setDone] = useState('')

  const load = useCallback(async () => setUse(await apiFetch('/vault/storage')), [])
  useEffect(() => {
    let bGone = false
    runLoad(load)
    apiFetch('/vault/storage/status').then((v) => !bGone && setOnline(v.Files), () => !bGone && setOnline(false))
    return () => {
      bGone = true
    }
  }, [load, runLoad])

  const empty = () => run(async () => {
    try {
      const aItems = await apiFetch('/vault/trash')
      const v = await bulkSend('purge', aItems.map((x) => ({ kind: x.Type, id: x.Id })))
      if (v.Errors.length) throw new Error(v.Errors.join('. '))
      setDone(t('purgedMany', { n: v.Done }))
    } finally {
      setAsk(false)
      await load()
    }
  })

  if (!vUse) return <Notice>{sError}</Notice>
  const { Files: vFiles, Database: vDb } = vUse
  const nTop = Math.max(vFiles.Pct, vDb.Pct)
  const sLevel = nTop >= 90 ? 'storageFull' : nTop >= 75 ? 'storageWarn' : 'storageOk'
  const used = (v) => t('storageUsed', { a: formatBytes(v.Used, sLang), b: formatBytes(v.Limit, sLang) })
  return (
    <div className="min-w-0 space-y-4">
      <section className={`card store-sum ${sLevel}`}>
        <h2 className="text-xl font-bold">{t('storage')}: {t(sLevel)}</h2>
        <p className="text-muted">{t(nTop >= 75 ? 'storageFullHint' : 'storageNote')}</p>
        <dl>
          <div><dt>{t('storageFiles')}</dt><dd>{used(vFiles)}</dd></div>
          <div><dt>{t('storageDb')}</dt><dd>{used(vDb)}</dd></div>
          <div><dt>{t('storagePlan')}</dt><dd>{t('storageFree')}</dd></div>
        </dl>
      </section>
      <Notice>{sError}</Notice>
      {sDone && <Notice sType="ok">{sDone}</Notice>}
      <div className="stores">
        <StoreCard sIcon="cloud" sTitle={t('storageFiles')} sAt={t('storageFilesAt')} vUse={vFiles} bOnline={bOnline} aParts={[
          { sLabel: t('kindPDF'), nSize: vFiles.Kinds.PDF, sTone: 'one' },
          { sLabel: t('kindIMAGE'), nSize: vFiles.Kinds.IMAGE, sTone: 'two' },
          { sLabel: t('kindDOC'), nSize: vFiles.Kinds.DOC, sTone: 'three' },
          { sLabel: t('trash'), sSub: t('nFiles', { n: vFiles.TrashCount }), nSize: vFiles.Trash, sTone: 'gone' },
        ]}>
          <Button sKind="plain" className="mt-4 w-full" disabled={!vFiles.TrashCount} onClick={() => (setDone(''), setAsk(true))}>{t('emptyTrash')}</Button>
        </StoreCard>
        <StoreCard sIcon="storage" sTitle={t('storageDb')} sAt={t('storageDbAt')} vUse={vDb} bOnline aParts={[
          { sLabel: t('dbData'), nSize: vDb.Data, sTone: 'one' },
          { sLabel: t('dbIndex'), nSize: vDb.Index, sTone: 'two' },
        ]} />
      </div>
      <BackupCard />
      {bAsk && (
        <Modal sTitle={t('emptyTrashAsk')} onClose={() => setAsk(false)}>
          <p>{t('emptyTrashText')}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button sKind="plain" onClick={() => setAsk(false)}>{t('cancel')}</Button>
            <Button sKind="danger" bBusy={bBusy} onClick={empty}>{t('purge')}</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
