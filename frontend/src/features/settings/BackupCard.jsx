// =========================
// CADANGAN DATABASE: daftar (tanggal & isi), cadangkan sekarang, unduh, pulihkan
// Daftarnya langsung dari B2.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { formatBytes, formatDay, timeAgo } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { IconButton } from '../../shared/Toggles.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { Pager } from '../notice/NoticeParts.jsx'
import { saveBlob } from '../vault/saveBlob.js'
import RestoreDialog from './RestoreDialog.jsx'

const nPAGE = 5

// "2026-12-23 16.40" menurut jam perangkat ini
const fileDate = (pDate) => new Date(pDate).toLocaleString('sv-SE').slice(0, 16).replace(':', '.')

export default function BackupCard() {
  const { t, sLang } = usePrefs()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vData, setData] = useState(null)
  const [nPage, setPage] = useState(1)
  const [vPick, setPick] = useState(null)
  const [sDone, setDone] = useState('')

  const load = useCallback(async () => setData(await apiFetch('/backups')), [])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const make = () => run(async () => {
    setDone('')
    await apiPost('/backups')
    await load()
    setPage(1)
    setDone(t('backupMade'))
  })
  const download = (v) => run(async () => {
    const { Url } = await apiFetch(`/backups/${v.Name}/url`)
    const vResponse = await fetch(Url, { credentials: 'omit' })
    if (!vResponse.ok) throw new Error(t('backupNoFile'))
    saveBlob(await vResponse.blob(), `MyVault cadangan ${fileDate(v.At)}.myv`)
  })

  const aItems = vData?.Items ?? []
  const nPages = Math.max(Math.ceil(aItems.length / nPAGE), 1)
  return (
    <section aria-label={t('backups')} className="card store">
      <div className="store-head backup-head">
        <span className="store-icon"><Icon sName="restore" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{t('backups')}</h3>
          <p className="text-sm text-muted">{vData && (aItems.length ? t('backupLast', { d: timeAgo(aItems[0].At, sLang) }) : t('backupNone'))}</p>
        </div>
        <Button sKind="plain" bBusy={bBusy} onClick={make}>{t('backupNow')}</Button>
      </div>
      <p className="mt-3 text-sm text-muted">{t('backupHint')}</p>
      <div className="mt-3 space-y-3 empty:hidden">
        {sError && <Notice>{sError}</Notice>}
        {sDone && <Notice sType="ok">{sDone}</Notice>}
      </div>
      {aItems.length > 0 && (
        <ul className="backups">
          {aItems.slice((nPage - 1) * nPAGE, nPage * nPAGE).map((v) => (
            <li key={v.Name}>
              <div className="backup-text">
                <b className="font-semibold">{formatDay(v.At, sLang)}</b>
                <small>{t('backupHas', { a: v.Files, b: v.Folders, c: v.Shares })} · {t(`backup${v.Kind}`)} · {formatBytes(v.Size, sLang)}</small>
              </div>
              <IconButton sIcon="download" sLabel={t('backupGet', { d: formatDay(v.At, sLang) })} disabled={bBusy} onClick={() => download(v)} />
              {vData.CanRestore && <Button sKind="plain" aria-label={t('backupRestoreOf', { d: formatDay(v.At, sLang) })} onClick={() => (setDone(''), setPick(v))}>{t('restore')}</Button>}
            </li>
          ))}
        </ul>
      )}
      {nPages > 1 && <div className="mt-3 flex justify-end"><Pager nPage={nPage} nPages={nPages} onPage={setPage} /></div>}
      {vPick && <RestoreDialog vItem={vPick} bCanPin={vData.CanPin} onClose={() => setPick(null)} onDone={() => runLoad(load)} />}
    </section>
  )
}
