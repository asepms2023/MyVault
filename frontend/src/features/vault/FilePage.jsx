// =========================
// HALAMAN FILE: pratinjau, unduh, keterangan, tindakan
// =========================
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { apiPost } from '../../shared/api.service.js'
import { formatBytes, formatDate } from '../../shared/format.js'
import BackTitle from '../../shared/BackTitle.jsx'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { Button } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import ShareDialog from '../share/ShareDialog.jsx'
import FilePreview from './FilePreview.jsx'
import { download } from './saveBlob.js'
import { leftLinks } from './bulkApi.js'
import useFile from './useFile.js'
import useItemActions from './useItemActions.jsx'

export default function FilePage() {
  const { t, sLang } = usePrefs()
  const { iFile } = useParams()
  const vNavigate = useNavigate()
  const { bBusy, sError, run, runLoad } = useAction()
  const [bSharing, setSharing] = useState(false)
  const { vFile, vBlob, bFailed, load } = useFile(iFile, runLoad)
  useErrorToast(vFile ? sError : '')
  const toast = useToast()
  useMenuPlace(vFile?.WarrantyId ? null : vFile ? (vFile.Shared ? '/shared' : '/') : sError ? '/' : null, Boolean(sError && !vFile))

  const sBack = vFile?.FolderId ? `/folder/${vFile.FolderId}` : vFile?.Shared ? '/shared' : '/'
  const { act, vDialog } = useItemActions({
    onTrash: () => run(async () => {
      const { Links } = await apiPost('/vault/trash', { kind: 'FILE', id: vFile.Id })
      toast.success(t('trashed', { name: vFile.Name }) + leftLinks(Links, t))
      vNavigate(sBack, { replace: true })
    }),
    onChanged: () => runLoad(load),
  })

  if (!vFile)
    return sError ? (
      <div className="card empty">
        <h1 className="text-xl font-semibold">{sError}</h1>
        <p className="mt-1 text-muted">{t('notFoundHint')}</p>
        <Link to="/" className="link">{t('toFiles')}</Link>
      </div>
    ) : null

  if (vFile.WarrantyId) return <Navigate to={`/warranty/${vFile.WarrantyId}`} replace /> // file garansi hanya diatur dari menu Garansi

  const sWhere = [t(vFile.Shared ? 'titleShared' : 'titleMine'), ...vFile.Path.map((v) => v.Name)].join(' / ')
  return (
    <>
      <nav className="crumbs laptop-only"><Link to={sBack}>{sWhere}</Link></nav>
      <BackTitle sTo={sBack} sToName={vFile.Path.slice(-1)[0]?.Name ?? t(vFile.Shared ? 'titleShared' : 'titleMine')}>{vFile.Name}</BackTitle>
      <div className="file-view">
        <div className="card preview">{bFailed ? <p className="preview-note">{t('openFailed')}</p> : <FilePreview vFile={vFile} vBlob={vBlob} />}</div>
        <aside className="space-y-4">
          <Button className="flex w-full items-center justify-center gap-2" disabled={!vBlob} onClick={() => download(vBlob, vFile)}><Icon sName="download" /> {t('download')}</Button>
          <a href={`/view/${vFile.Id}`} target="_blank" rel="noopener" className="btn btn-plain flex w-full items-center justify-center gap-2"><Icon sName="external" /> {t('openTab')}</a>
          <div className="card p-2">
            {[['share', 'share', 'share'], ['qr', 'qr', 'qrLink'], ['edit', 'edit', 'edit'], ['move', 'move', 'move'], ['trash', 'trash', 'toTrash']].map(([sAct, sIcon, sLabel]) => (
              <button key={sAct} type="button" disabled={bBusy} onClick={() => (sAct === 'share' ? setSharing(true) : act(sAct, vFile, false))} className={`menu-item ${sAct === 'trash' ? 'danger' : ''}`}>
                <Icon sName={sIcon} /> {t(sLabel)}
              </button>
            ))}
          </div>
          <dl className="card facts">
            {vFile.Sensitive && <div><dt><Icon sName="shield" className="icon-sm" /></dt><dd>{t('sensitive')}</dd></div>}
            <div><dt>{t('size')}</dt><dd>{formatBytes(vFile.Size, sLang)}</dd></div>
            <div><dt>{t('updated')}</dt><dd>{formatDate(vFile.Updated, sLang, true)}</dd></div>
            <div><dt>{t('owner')}</dt><dd>{vFile.Owner}</dd></div>
            {vFile.Note && <div className="block"><dt>{t('note')}</dt><dd className="whitespace-pre-line">{vFile.Note}</dd></div>}
          </dl>
        </aside>
      </div>
      {vDialog}
      {bSharing && <ShareDialog aRefs={[{ kind: 'FILE', id: vFile.Id, name: vFile.Name }]} onClose={() => setSharing(false)} />}
    </>
  )
}
