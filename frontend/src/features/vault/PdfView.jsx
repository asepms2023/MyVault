// =========================
// PEMBACA PDF (sama di laptop, Android, dan iPhone). Halaman digambar saat mendekati layar.
// =========================
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs'
import sWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Notice } from '../../shared/ui.jsx'

pdfjs.GlobalWorkerOptions.workerSrc = sWorker

const nMAX_PIXELS = 16_000_000 // batas canvas di iPhone

// =========================
// LINK DI DALAM PDF. Hanya alamat web, email, dan telepon; selalu dibuka di tab baru.
// Posisi dalam persen, jadi tetap pas saat halaman diperbesar.
// =========================
async function readLinks(pPage, pView) {
  const aAll = await pPage.getAnnotations({ intent: 'display' })
  return aAll.filter((v) => v.subtype === 'Link' && (/^(https?|mailto|tel):/i.test(v.url ?? '') || v.dest)).map((v) => {
    const [x1, y1] = pView.convertToViewportPoint(v.rect[0], v.rect[1])
    const [x2, y2] = pView.convertToViewportPoint(v.rect[2], v.rect[3])
    const pct = (n, nAll) => `${(n * 100) / nAll}%`
    return {
      sId: v.id, sUrl: v.url, vDest: v.dest,
      vStyle: { left: pct(Math.min(x1, x2), pView.width), top: pct(Math.min(y1, y2), pView.height), width: pct(Math.abs(x2 - x1), pView.width), height: pct(Math.abs(y2 - y1), pView.height) },
    }
  })
}

function Page({ vDoc, nPage, nTotal, nZoom, onPage }) {
  const { t } = usePrefs()
  const vBox = useRef(null)
  const vCanvas = useRef(null)
  const vText = useRef(null)
  const [nRatio, setRatio] = useState(1.414)
  const [aLinks, setLinks] = useState([])

  // Halaman yang sedang di tengah layar, untuk nomor halaman
  useEffect(() => {
    if (!onPage) return undefined
    const vWatch = new IntersectionObserver(([e]) => e.isIntersecting && onPage(nPage, nTotal), { rootMargin: '-45% 0px -45% 0px' })
    vWatch.observe(vBox.current)
    return () => vWatch.disconnect()
  }, [onPage, nPage, nTotal])

  // Link ke bagian lain di dokumen yang sama (mis. daftar isi)
  async function jump(pDest) {
    const aDest = typeof pDest === 'string' ? await vDoc.getDestination(pDest) : pDest
    if (!aDest) return
    const nTo = typeof aDest[0] === 'number' ? aDest[0] : await vDoc.getPageIndex(aDest[0])
    vBox.current?.parentElement?.querySelector(`[data-page="${nTo + 1}"]`)?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    let vTask = null
    let vWords = null
    let bGone = false
    async function draw() {
      const vPage = await vDoc.getPage(nPage)
      if (bGone) return
      const vBase = vPage.getViewport({ scale: 1 })
      setRatio(vBase.height / vBase.width)
      setLinks(await readLinks(vPage, vBase))
      if (bGone) return
      const nCss = vBox.current.clientWidth / vBase.width
      const nScale = Math.min(nCss * Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(nMAX_PIXELS / (vBase.width * vBase.height)))
      const vView = vPage.getViewport({ scale: nScale })
      vCanvas.current.width = vView.width
      vCanvas.current.height = vView.height
      vTask = vPage.render({ canvas: vCanvas.current, viewport: vView })
      await vTask.promise
      if (bGone) return
      // Teks tak terlihat di atas gambar, supaya bisa disorot dan disalin
      vText.current.replaceChildren()
      vText.current.style.setProperty('--total-scale-factor', nCss)
      vWords = new pdfjs.TextLayer({ textContentSource: vPage.streamTextContent(), container: vText.current, viewport: vPage.getViewport({ scale: nCss }) })
      await vWords.render()
    }
    const vWatch = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      vWatch.disconnect()
      draw().catch(() => {})
    }, { rootMargin: '600px' })
    vWatch.observe(vBox.current)
    return () => {
      bGone = true
      vWatch.disconnect()
      vTask?.cancel()
      vWords?.cancel()
    }
  }, [vDoc, nPage, nZoom])
  return (
    <div ref={vBox} data-page={nPage} className="pdf-page" style={{ paddingBottom: `${nRatio * 100}%` }}>
      <canvas ref={vCanvas} role="img" aria-label={t('page', { n: nPage, m: nTotal })} />
      <div ref={vText} className="pdf-text" />
      {aLinks.map((v) => (v.sUrl ? (
        <a key={v.sId} href={v.sUrl} title={v.sUrl} aria-label={v.sUrl} target="_blank" rel="noopener noreferrer" className="pdf-link" style={v.vStyle} />
      ) : (
        <button key={v.sId} type="button" aria-label={t('jump')} onClick={() => jump(v.vDest)} className="pdf-link" style={v.vStyle} />
      )))}
    </div>
  )
}

export default function PdfView({ vBlob, nZoom, onPage }) {
  const { t } = usePrefs()
  const [vDoc, setDoc] = useState(null)
  const [bError, setError] = useState(false)
  useEffect(() => {
    let vTask = null
    let bGone = false
    vBlob.arrayBuffer().then((bData) => {
      if (bGone) return
      vTask = pdfjs.getDocument({ data: bData, wasmUrl: '/pdfjs/', isEvalSupported: false, enableXfa: false })
      vTask.promise.then((v) => !bGone && setDoc(v), () => !bGone && setError(true))
    })
    return () => {
      bGone = true
      vTask?.destroy()
    }
  }, [vBlob])
  if (bError) return <Notice>{t('openFailed')}</Notice>
  if (!vDoc) return <p className="preview-note">{t('opening')}</p>
  return Array.from({ length: vDoc.numPages }, (_, i) => <Page key={i} vDoc={vDoc} nPage={i + 1} nTotal={vDoc.numPages} nZoom={nZoom} onPage={onPage} />)
}
