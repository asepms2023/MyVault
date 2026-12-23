// =========================
// PILIH WARNA: warna siap pakai atau atur R, G, B sendiri
// Layar berubah saat digeser; disimpan ke akun saat dilepas.
// =========================
import { aPRESETS, sDEFAULT_ACCENT, toHex, toRgb } from '../../shared/accent.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { TextButton } from '../../shared/ui.jsx'

export default function AccentPicker({ onSave }) {
  const { t, sAccent, setAccent } = usePrefs()
  const aRgb = toRgb(sAccent)
  const change = (pIndex, pValue) => setAccent(toHex(aRgb.map((n, i) => (i === pIndex ? Number(pValue) : n))))
  const commit = () => onSave({ accent: sAccent })

  return (
    <fieldset>
      <legend className="font-medium">{t('accent')}</legend>
      <div className="swatches">
        {aPRESETS.map((sHex) => (
          <button
            key={sHex}
            type="button"
            aria-label={sHex}
            aria-pressed={sAccent === sHex}
            onClick={() => onSave({ accent: sHex })}
            style={{ backgroundColor: sHex }}
            className="swatch"
          >
            {sAccent === sHex && (
              <span className="swatch-check">
                <Icon sName="check" className="icon-sm" />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {['red', 'green', 'blue'].map((sKey, i) => (
          <label key={sKey} className="slider-row">
            <span>{t(sKey)}</span>
            <input
              type="range"
              min="0"
              max="255"
              value={aRgb[i]}
              onChange={(e) => change(i, e.target.value)}
              onPointerUp={commit}
              onKeyUp={commit}
              style={{ '--slide': ['#E53935', '#43A047', '#1E88E5'][i] }}
            />
            <span className="text-right tabular-nums text-muted">{aRgb[i]}</span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">{t('accentHint')}</p>
      {sAccent !== sDEFAULT_ACCENT && <TextButton onClick={() => onSave({ accent: sDEFAULT_ACCENT })}>{t('resetColor')}</TextButton>}
    </fieldset>
  )
}
