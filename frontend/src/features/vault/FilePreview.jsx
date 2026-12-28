// =========================
// ISI FILE menurut jenisnya. Dipakai halaman file dan penampil layar penuh.
// =========================
import { lazy, Suspense, useEffect, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'

const PdfView = lazy(() => import('./PdfView.jsx'))
const DocxView = lazy(() => import('./DocxView.jsx'))
const SheetView = lazy(() => import('./SheetView.jsx'))
const SlidesView = lazy(() => import('./SlidesView.jsx'))
const vVIEWS = { pdf: PdfView, docx: DocxView, xlsx: SheetView, csv: SheetView, pptx: SlidesView }

const nMAX_TEXT = 200_000 // log besar membuat browser berat bila ditampilkan semua

function TextView({ vBlob }) {
  const { t } = usePrefs()
  const [sText, setText] = useState('')
  useEffect(() => {
    vBlob.text().then(setText)
  }, [vBlob])
  return (
    <>
      <pre className="text-view">{sText.slice(0, nMAX_TEXT)}</pre>
      {sText.length > nMAX_TEXT && <p className="preview-foot">{t('textMore')}</p>}
    </>
  )
}

function ImageView({ vBlob, sName }) {
  const { t } = usePrefs()
  const [sUrl, setUrl] = useState('')
  const [bError, setError] = useState(false)
  useEffect(() => {
    const s = URL.createObjectURL(vBlob)
    setUrl(s)
    return () => URL.revokeObjectURL(s)
  }, [vBlob])
  if (bError) return <p className="preview-note">{t('noPreview')}</p>
  return sUrl && <img src={sUrl} alt={sName} onError={() => setError(true)} className="mx-auto block max-w-full" />
}

// nZoom diisi oleh penampil layar penuh; tanpa itu, Word memakai tombol perbesarnya sendiri
export default function FilePreview({ vFile, vBlob, nZoom, onPage }) {
  const { t } = usePrefs()
  if (!vBlob) return <p className="preview-note">{t('opening')}</p>
  if (vFile.Kind === 'IMAGE') return <ImageView vBlob={vBlob} sName={vFile.Name} />
  if (['txt', 'log'].includes(vFile.Ext)) return <TextView vBlob={vBlob} />
  const View = vVIEWS[vFile.Ext]
  if (View)
    return (
      <Suspense fallback={<p className="preview-note">{t('opening')}</p>}>
        <View vBlob={vBlob} sName={vFile.Name} sExt={vFile.Ext} nZoom={nZoom} onPage={onPage} />
      </Suspense>
    )
  return <p className="preview-note">{t('noPreview')}</p>
}
