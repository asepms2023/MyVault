// =========================
// PRATINJAU WORD (.docx). Diolah sepenuhnya di browser; isi dokumen tidak dikirim ke layanan lain.
// Link dibuka di tab baru yang bebas dari batasan bingkai, supaya situs tujuannya berfungsi normal.
// Ditampilkan di bingkai tertutup (sandbox tanpa skrip), jadi isi dokumen tidak bisa menjalankan apa pun.
// =========================
import { renderAsync } from 'docx-preview'
import { useCallback, useEffect, useRef, useState } from 'react'
import IconButton from '../../shared/IconButton.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { checkZip } from './readers/zip.js'

const sSTYLE = 'html,body{margin:0;background:#fff;overflow:hidden}.docx-wrapper{background:#fff!important;padding:0!important;display:block!important}.docx-wrapper>section.docx{box-shadow:none!important;margin:0 auto!important;border-bottom:1px solid #dde0e6}'

export default function DocxView({ vBlob, sName, nZoom: nOuter }) {
  const { t } = usePrefs()
  const vFrame = useRef(null)
  const [sState, setState] = useState('work') // work | ready | error | big
  const [nZoomUser, setZoom] = useState(1)

  // Halaman Word lebarnya tetap: dikecilkan agar pas di layar, tinggi bingkai mengikuti isi
  const fit = useCallback(() => {
    const vDoc = vFrame.current?.contentDocument
    const vPage = vDoc?.querySelector('section.docx')
    if (!vPage) return
    vDoc.body.style.zoom = 1
    const nWide = Math.max(...[...vDoc.querySelectorAll('section.docx')].map((v) => v.offsetWidth))
    const nZoom = Math.min(2.5, vFrame.current.clientWidth / nWide)
    vDoc.body.style.zoom = nZoom
    vFrame.current.style.height = `${Math.ceil(vDoc.body.getBoundingClientRect().height * (vDoc.body.currentCSSZoom ? 1 : nZoom)) + 2}px`
  }, [])

  useEffect(fit, [fit, nZoomUser, nOuter])

  useEffect(() => {
    let bGone = false
    const vDoc = vFrame.current.contentDocument
    vDoc.head.innerHTML = '<meta charset="utf-8">'
    vDoc.body.innerHTML = ''
    const vHold = vDoc.createElement('div')
    // Batas halaman tersimpan dari Word sering tidak cocok dengan huruf di browser, jadi hanya pemisah halaman
    // yang sengaja dibuat yang dipakai. Kaki halaman disembunyikan karena nomor halamannya akan salah.
    checkZip(vBlob).then(() => renderAsync(vBlob, vHold, vDoc.head, { inWrapper: true, breakPages: true, useBase64URL: true, renderAltChunks: false, ignoreLastRenderedPageBreak: true, renderFooters: false }))
      .then(() => {
        if (bGone) return
        vDoc.body.replaceChildren(vHold)
        const vStyle = vDoc.createElement('style')
        vStyle.textContent = sSTYLE
        vDoc.head.appendChild(vStyle)
        vDoc.querySelectorAll('a[href]').forEach((v) => {
          if (/^(https?|mailto|tel):/i.test(v.getAttribute('href'))) Object.assign(v, { target: '_blank', rel: 'noopener noreferrer' })
          else if (!v.getAttribute('href').startsWith('#')) v.removeAttribute('href')
        })
        setState('ready')
        requestAnimationFrame(fit)
        setTimeout(fit, 400) // gambar & huruf bawaan dokumen selesai dimuat
      })
      .catch((vErr) => !bGone && setState(vErr.message === 'fileTooBig' ? 'big' : 'error'))
    window.addEventListener('resize', fit)
    return () => {
      bGone = true
      window.removeEventListener('resize', fit)
    }
  }, [vBlob, fit])

  return (
    <>
      {sState !== 'ready' && <p className="preview-note">{t({ work: 'opening', big: 'fileTooBig' }[sState] ?? 'noPreview')}</p>}
      {sState === 'ready' && !nOuter && (
        <div className="zoom">
          <IconButton sIcon="minus" sLabel={t('zoomOut')} disabled={nZoomUser <= 1} onClick={() => setZoom((n) => n - 0.5)} />
          <span className="tabular-nums">{nZoomUser * 100}%</span>
          <IconButton sIcon="plus" sLabel={t('zoomIn')} disabled={nZoomUser >= 3} onClick={() => setZoom((n) => n + 0.5)} />
        </div>
      )}
      <div className="overflow-x-auto">
        <iframe ref={vFrame} title={sName} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" className="doc-frame" style={{ width: `${nZoomUser * 100}%` }} hidden={sState === 'error' || sState === 'big'} />
      </div>
      {sState === 'ready' && <p className="preview-foot">{t('docxNote')}</p>}
    </>
  )
}
