// =========================
// KOMPONEN DASAR: tombol, pesan, input, input kode 6 digit
// =========================
import { useId, useState } from 'react'
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'

export function Button({ sKind = 'primary', bBusy, children, className = '', type = 'button', ...vProps }) {
  const { t } = usePrefs()
  return (
    <button
      type={type}
      {...vProps}
      disabled={bBusy || vProps.disabled}
      className={`btn btn-${sKind} ${className}`}
    >
      {bBusy ? t('wait') : children}
    </button>
  )
}

export function TextButton({ children, className = '', ...vProps }) {
  return (
    <button type="button" {...vProps} className={`link ${className}`}>
      {children}
    </button>
  )
}

export function Notice({ sType = 'error', children }) {
  if (!children) return null
  return (
    <p role={sType === 'error' ? 'alert' : 'status'} className={`notice notice-${sType}`}>
      {children}
    </p>
  )
}

export function Field({ sLabel, sHint, type = 'text', ...vProps }) {
  const { t } = usePrefs()
  const sId = useId()
  const [bShow, setShow] = useState(false)
  const bPassword = type === 'password'
  return (
    <div>
      <label htmlFor={sId} className="font-medium">
        {sLabel}
      </label>
      <div className="field">
        <input
          {...vProps}
          id={sId}
          type={bPassword && bShow ? 'text' : type}
          aria-describedby={sHint ? `${sId}h` : undefined}
          className={`field-input ${bPassword ? 'has-eye' : ''}`}
        />
        {bPassword && (
          <button
            type="button"
            onClick={() => setShow((b) => !b)}
            aria-label={t(bShow ? 'hidePw' : 'showPw')}
            title={t(bShow ? 'hidePw' : 'showPw')}
            className="field-eye"
          >
            <Icon sName={bShow ? 'eye-off' : 'eye'} />
          </button>
        )}
      </div>
      {sHint && (
        <p id={`${sId}h`} className="mt-1.5 text-sm text-muted">
          {sHint}
        </p>
      )}
    </div>
  )
}

// =========================
// KODE 6 DIGIT (OTP & PIN)
// Satu input asli di atas enam kotak: tempel (paste) dan isi otomatis OTP dari HP tetap berfungsi.
// Saat bBusy, input hanya dibuat readOnly (bukan disabled) supaya keyboard HP tidak menutup.
// =========================
export function CodeInput({ sLabel, sValue, onChange, onFull, bSecret = false, bAutoFocus = true, bBusy }) {
  const { t } = usePrefs()
  const [bFocus, setFocus] = useState(false)
  function change(e) {
    const sNew = e.target.value.replace(/\D/g, '').slice(0, 6)
    if (bBusy || sNew === sValue) return
    onChange(sNew)
    if (sNew.length === 6) onFull?.(sNew)
  }
  return (
    <label className="block">
      <span className="flex justify-between font-medium">
        {sLabel}
        <span role="status" className="font-normal text-muted">{bBusy ? t('checking') : ''}</span>
      </span>
      <span className="code">
        <span aria-hidden="true" className={`code-cells ${bBusy ? 'breathe' : ''}`}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`code-cell tabular-nums ${bFocus && !bBusy && i === Math.min(sValue.length, 5) ? 'active' : ''}`}>
              {sValue[i] !== undefined && (bSecret ? <span className="code-dot pop" /> : <span className="pop">{sValue[i]}</span>)}
            </span>
          ))}
        </span>
        <input
          type={bSecret ? 'password' : 'text'}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={bSecret ? 'off' : 'one-time-code'}
          autoFocus={bAutoFocus}
          value={sValue}
          readOnly={bBusy}
          onChange={change}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          className="code-input"
        />
      </span>
    </label>
  )
}

// Pilihan dua opsi (tema, bahasa)
export function Segmented({ sLabel, aOptions, sValue, onChange }) {
  return (
    <fieldset>
      <legend className="font-medium">{sLabel}</legend>
      <div className="segmented">
        {aOptions.map(([sKey, sText]) => (
          <button key={sKey} type="button" aria-pressed={sValue === sKey} onClick={() => onChange(sKey)}>
            {sText}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
