// Pilihan lama link. Nilai: angka hari, null = tanpa batas, NaN = isian sendiri belum benar
import { useState } from 'react'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Field, Notice } from '../../shared/ui.jsx'

const aDAYS = [3, 7, 14, 30]

export default function DaysPicker({ nDays, onChange, sLabel }) {
  const { t, sLang } = usePrefs()
  const [bCustom, setCustom] = useState(false)
  const pick = (n) => (setCustom(false), onChange(n))
  return (
    <fieldset>
      <legend className="font-medium">{sLabel ?? t('howLong')}</legend>
      <div className="chips mt-2">
        {aDAYS.map((n) => <button key={n} type="button" aria-pressed={!bCustom && nDays === n} onClick={() => pick(n)} className="chip">{t('nDays', { n })}</button>)}
        <button type="button" aria-pressed={bCustom} onClick={() => (setCustom(true), onChange(Number.NaN))} className="chip">{t('customDays')}</button>
        <button type="button" aria-pressed={!bCustom && nDays === null} onClick={() => pick(null)} className="chip">{t('noLimit')}</button>
      </div>
      {bCustom && (
        <div className="mt-3 max-w-48">
          <Field sLabel={t('customDaysLabel')} type="number" inputMode="numeric" min="1" max="365" autoFocus value={Number.isNaN(nDays) || nDays === null ? '' : nDays} onChange={(e) => {
            const n = Number(e.target.value)
            onChange(Number.isInteger(n) && n >= 1 && n <= 365 ? n : Number.NaN)
          }} />
        </div>
      )}
      {nDays > 0 && <p className="mt-3"><span className="pill"><Icon sName="clock" className="icon-sm" />{t('endedOn', { d: formatDate(Date.now() + (nDays * 86400000), sLang) })}</span></p>}
      {!bCustom && nDays === null && <div className="mt-3"><Notice sType="info">{t('noLimitWarn')}</Notice></div>}
    </fieldset>
  )
}
