// =========================
// POWERPOINT: slide berurutan ke bawah, diperkecil atau diperbesar mengikuti lebar layar
// =========================
import { useEffect, useRef, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import readPptx from './readers/pptx.js'

const nWIDTH = 960 // lebar gambar dasar; ukuran akhirnya memakai transform

function Lines({ vText, nPt }) {
  return vText.aLines.map((v, i) => (
    <p key={i} style={{ textAlign: v.sAlign, paddingLeft: `${v.nLevel * 1.2 + (v.sBullet && v.aRuns.length ? 1 : 0)}em`, textIndent: v.sBullet && v.aRuns.length ? '-1em' : 0, minHeight: v.nBase * nPt * 1.15, fontSize: v.nBase * nPt }}>
      {v.sBullet && v.aRuns.length > 0 && <span className="slide-dot">{v.sBullet}</span>}
      {v.aRuns.map((r, j) => <span key={j} style={{ fontSize: r.nSize * nPt, fontWeight: r.bBold ? 700 : undefined, fontStyle: r.bItalic ? 'italic' : undefined, textDecoration: r.bLine ? 'underline' : undefined, color: r.sColor }}>{r.s}</span>)}
    </p>
  ))
}

function Shape({ v, k }) {
  const nPt = 12700 * k
  const vBox = { left: v.x * k, top: v.y * k, width: v.w * k, height: v.h * k, transform: v.nTurn ? `rotate(${v.nTurn}deg)` : undefined }
  if (v.sUrl) return <img src={v.sUrl} alt={v.sAlt} style={vBox} />
  if (v.aTable)
    return (
      <table style={{ ...vBox, height: undefined }}><tbody>
        {v.aTable.map((a, i) => <tr key={i}>{a.map((c, j) => <td key={j} colSpan={c.nCol} rowSpan={c.nRow} style={{ backgroundColor: c.sFill }}><Lines vText={c.vText} nPt={nPt} /></td>)}</tr>)}
      </tbody></table>
    )
  return <div className="slide-box" style={{ ...vBox, backgroundColor: v.sFill, border: v.sLine ? `1px solid ${v.sLine}` : undefined, borderRadius: v.sRound || undefined, justifyContent: v.vText?.sAnchor, color: v.sInk }}>{v.vText && <Lines vText={v.vText} nPt={nPt} />}</div>
}

export default function SlidesView({ vBlob, onPage }) {
  const { t } = usePrefs()
  const vHold = useRef(null)
  const [vDeck, setDeck] = useState(null)
  const [sError, setError] = useState('')
  const [nScale, setScale] = useState(0)
  useEffect(() => {
    let bGone = false
    let vMine = null
    readPptx(vBlob).then((v) => {
      vMine = v
      if (bGone) v.close()
      else setDeck(v)
    }, (vErr) => !bGone && setError(vErr.message === 'fileTooBig' ? 'fileTooBig' : 'noPreview'))
    return () => {
      bGone = true
      vMine?.close()
    }
  }, [vBlob])
  useEffect(() => {
    const el = vHold.current
    if (!el || !vDeck) return undefined
    const fit = () => setScale(el.clientWidth / nWIDTH)
    fit()
    const vWatch = new ResizeObserver(fit)
    vWatch.observe(el)
    return () => vWatch.disconnect()
  }, [vDeck])
  // Nomor slide yang sedang dilihat, untuk penampil layar penuh
  useEffect(() => {
    if (!vDeck || !onPage || !nScale) return undefined
    onPage(1, vDeck.aSlides.length)
    const vSee = new IntersectionObserver((a) => a.forEach((v) => v.isIntersecting && onPage(Number(v.target.dataset.n), vDeck.aSlides.length)), { rootMargin: '-45% 0px -45% 0px' })
    vHold.current.querySelectorAll('.slide').forEach((v) => vSee.observe(v))
    return () => vSee.disconnect()
  }, [vDeck, onPage, nScale])
  if (sError) return <p className="preview-note">{t(sError)}</p>
  if (!vDeck) return <p className="preview-note">{t('opening')}</p>
  const k = nWIDTH / vDeck.nWide
  const nHigh = vDeck.nHigh * k
  return (
    <>
      <div ref={vHold} className="slides">
        {nScale > 0 && vDeck.aSlides.map((v, i) => (
          <section key={i} data-n={i + 1} aria-label={t('slideOf', { n: i + 1 })} className="slide" style={{ height: nHigh * nScale }}>
            <div className="slide-page" style={{ width: nWIDTH, height: nHigh, transform: `scale(${nScale})`, backgroundColor: v.sBack, color: v.sInk }}>
              {v.aShapes.map((x, j) => <Shape key={j} v={x} k={k} />)}
            </div>
          </section>
        ))}
      </div>
      <p className="preview-foot">{t('slidesNote')}</p>
    </>
  )
}
