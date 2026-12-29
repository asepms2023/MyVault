// Pilihan watermark saat membagikan file sensitif, dengan contoh hasil yang berubah mengikuti tulisannya
import { useEffect, useRef, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Field, Notice } from '../../shared/ui.jsx'
import { fetchDecrypted } from '../vault/vaultCrypto.js'
import { drawMark, loadImage, newCanvas } from './stamp.js'

function Sample({ vFile, sText }) {
  const { t } = usePrefs()
  const [vImg, setImg] = useState(null)
  const vBox = useRef(null)
  const { Url: sUrl, Key: sKey } = vFile.Thumb ?? {}
  useEffect(() => {
    if (!sUrl) return undefined
    let bGone = false
    fetchDecrypted(sUrl, sKey, 'image/jpeg').then(loadImage).then((v) => !bGone && setImg(v), () => {})
    return () => {
      bGone = true
    }
  }, [sUrl, sKey])
  useEffect(() => {
    const [nW, nH] = vImg ? [vImg.naturalWidth, vImg.naturalHeight] : [420, 300]
    const nScale = 840 / Math.max(nW, nH)
    const [vFrom, vCtx] = newCanvas(nW * nScale, nH * nScale)
    if (vImg) vCtx.drawImage(vImg, 0, 0, vFrom.width, vFrom.height)
    else {
      vCtx.fillStyle = '#cbd5e1' // PDF tidak punya gambar kecil: halaman contoh
      for (let i = 0; i < 9; i += 1) vCtx.fillRect(70, 60 + i * 56, i % 3 === 2 ? 420 : 700, 16)
    }
    drawMark(vCtx, sText, vFrom.width, vFrom.height)
    const vTo = vBox.current
    vTo.width = vFrom.width
    vTo.height = vFrom.height
    vTo.getContext('2d').drawImage(vFrom, 0, 0)
  }, [vImg, sText])
  return (
    <figure>
      <figcaption className="mb-1.5 font-medium">{t('markSample')}</figcaption>
      <canvas ref={vBox} role="img" aria-label={`${t('markSample')}: ${sText}`} className="max-h-64 max-w-full rounded-[10px] border border-line" />
    </figure>
  )
}

export default function MarkBox({ aFiles, bOn, setOn, sText, setText, bAuto }) {
  const { t } = usePrefs()
  const aCan = aFiles.filter((v) => v.CanMark)
  const aCannot = aFiles.filter((v) => !v.CanMark)
  return (
    <div className="space-y-3">
      {aCan.length > 0 && (
        <div className="card space-y-4 p-4">
          <label className="check-row">
            <input type="checkbox" checked={bOn} onChange={(e) => setOn(e.target.checked)} />
            <span>
              <b className="block font-medium">{t('markOn')}</b>
              <span className="text-sm text-muted">{t(bOn ? 'markOnHint' : 'markOffHint')}</span>
            </span>
          </label>
          {bOn && bAuto && <p className="text-sm text-muted">{t('markAuto')}</p>}
          {bOn && !bAuto && (
            <>
              <Field sLabel={t('markTextLabel')} maxLength={120} value={sText} onChange={(e) => setText(e.target.value)} required />
              <Sample key={aCan[0].Id} vFile={aCan[0]} sText={sText.trim() || ' '} />
            </>
          )}
        </div>
      )}
      {aCannot.length > 0 && <Notice>{t('markCannot', { names: aCannot.map((v) => v.Name).join(', ') })}</Notice>}
    </div>
  )
}
