// =========================
// PENAMPIL LAYAR PENUH (tab baru dan penerima Bagikan): nomor halaman, perbesar, unduh. Link di dalam dokumen bisa diklik.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { IconButton } from '../../shared/Toggles.jsx'
import { Button } from '../../shared/ui.jsx'
import FilePreview from './FilePreview.jsx'

const aZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

export default function Viewer({ vFile, vBlob, sError, sBack, onDownload }) {
  const { t } = usePrefs()
  const [nZoom, setZoom] = useState(2) // urutan di aZOOMS
  const [vPage, setPage] = useState(null) // { n, m }
  const onPage = useCallback((n, m) => setPage({ n, m }), [])

  useEffect(() => {
    if (!vFile) return undefined
    const sOld = document.title
    document.title = vFile.Name
    return () => {
      document.title = sOld
    }
  }, [vFile])

  return (
    <div className="viewer">
      <header className="viewer-bar">
        {sBack && <Link to={sBack} aria-label={t('back')} title={t('back')} className="icon-btn"><Icon sName="left" /></Link>}
        <h1 className="viewer-name">{vFile?.Name}</h1>
        {vPage && <span className="viewer-page">{t('pageShort', vPage)}</span>}
        <span className="viewer-zoom">
          <IconButton sIcon="minus" sLabel={t('zoomOut')} disabled={!nZoom} onClick={() => setZoom((n) => n - 1)} />
          <span className="tabular-nums">{aZOOMS[nZoom] * 100}%</span>
          <IconButton sIcon="plus" sLabel={t('zoomIn')} disabled={nZoom === aZOOMS.length - 1} onClick={() => setZoom((n) => n + 1)} />
        </span>
        <Button className="flex items-center gap-2" aria-label={t('download')} disabled={!vBlob} onClick={onDownload}>
          <Icon sName="download" /> <span className="laptop-only">{t('download')}</span>
        </Button>
      </header>
      <main className="viewer-main">
        <div className="viewer-sheet" style={{ '--zoom': aZOOMS[nZoom] }}>
          {sError ? <p className="preview-note">{sError}</p> : vFile && <FilePreview vFile={vFile} vBlob={vBlob} nZoom={aZOOMS[nZoom]} onPage={onPage} />}
        </div>
      </main>
    </div>
  )
}
