// =========================
// PILIH WARNA: siap pakai, geser atau ketik R/G/B (0-255), atau ketik HEX. Kontras dengan tulisan putih dihitung langsung.
// =========================
import { useState } from 'react'
import { aPRESETS, isHex, nMIN_CONTRAST, toHex, toRgb, whiteContrast } from '../../shared/accent.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'

const aPARTS = [['red', '#DC2626'], ['green', '#16A34A'], ['blue', '#2563EB']]

export default function AccentPicker({ sHex, onChange }) {
  const { t, sLang } = usePrefs()
  const [sLast, setLast] = useState(sHex) // warna sah terakhir: dipakai geseran selama HEX belum lengkap diketik
  const sUse = isHex(sHex) ? sHex : sLast
  const aRgb = toRgb(sUse)
  const pick = (s) => {
    if (isHex(s)) setLast(s)
    onChange(s)
  }
  const part = (pIndex, pValue) => {
    const n = Math.max(0, Math.min(255, Math.round(Number(pValue) || 0)))
    pick(toHex(aRgb.map((v, i) => (i === pIndex ? n : v))))
  }
  const typeHex = (s) => {
    const sClean = s.replace(/[^#0-9a-f]/gi, '').replace(/(?!^)#/g, '')
    pick(`${sClean.startsWith('#') || !sClean ? '' : '#'}${sClean}`.slice(0, 7).toUpperCase())
  }
  const nRatio = whiteContrast(sHex)
  const bGood = nRatio >= nMIN_CONTRAST
  const num = (n) => n.toLocaleString(sLang === 'EN' ? 'en-GB' : 'id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (
    <fieldset>
      <legend className="font-medium">{t('accent')}</legend>
      <p className="text-sm text-muted">{t('accentHint')}</p>
      <div className="swatches">
        {aPRESETS.map((s) => {
          const bOn = sHex.toUpperCase() === s
          return <button key={s} type="button" aria-label={s} aria-pressed={bOn} onClick={() => pick(s)} style={{ backgroundColor: s }} className="swatch">{bOn && <Icon sName="check" />}</button>
        })}
      </div>
      <div className="mt-4 space-y-2.5">
        {aPARTS.map(([sKey, sColor], i) => (
          <div key={sKey} className="slider-row">
            <span>{t(sKey)}</span>
            <input type="range" min="0" max="255" aria-label={t(sKey)} value={aRgb[i]} onChange={(e) => part(i, e.target.value)} style={{ '--slide': sColor }} />
            <input type="number" min="0" max="255" inputMode="numeric" aria-label={t('valueOf', { name: t(sKey) })} value={aRgb[i]} onChange={(e) => part(i, e.target.value)} className="field-input num" />
          </div>
        ))}
        <div className="slider-row">
          <label htmlFor="hex">HEX</label>
          <input id="hex" className="field-input hex" maxLength={7} spellCheck={false} autoComplete="off" aria-invalid={!isHex(sHex)} value={sHex} onChange={(e) => typeHex(e.target.value)} />
          <span aria-hidden="true" className="hex-dot" style={{ backgroundColor: sUse }} />
        </div>
      </div>
      <p role="status" className="mt-3 flex flex-wrap items-center gap-2.5 text-sm">
        {isHex(sHex) ? (
          <>
            <span className={`pill ${bGood ? 'ok' : 'bad'}`}>{t('contrast', { n: num(nRatio) })}</span>
            <span className={bGood ? 'text-muted' : 'text-danger'}>{t(bGood ? 'contrastGood' : 'contrastBad')}</span>
          </>
        ) : <span className="text-danger">{t('hexBad')}</span>}
      </p>
    </fieldset>
  )
}
