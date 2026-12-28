// =========================
// SATU GARANSI di formulir: berakhir kapan (tanggal lengkap atau bulan & tahun), dan kapan diingatkan
// =========================
import { useId } from 'react'
import { formatDate } from '../../shared/format.js'
import IconButton from '../../shared/IconButton.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Field } from '../../shared/ui.jsx'
import { addMonths, isValidEnd, monthNames, slotDay, slotLabel, slotsFor, todayText } from './warrantyDates.js'

const aLENGTHS = [6, 12, 24, 36]
const nYEAR = new Date().getFullYear()

export const newCover = () => ({ sKey: crypto.randomUUID?.() ?? String(Math.random()), sLabel: '', bMonth: false, sEnd: '', aRemind: null })

function Seg({ sLabel, aOptions, onPick }) {
  return (
    <div className="seg" role="group" aria-label={sLabel}>
      {aOptions.map(([v, s, bOn]) => <button key={String(v)} type="button" aria-pressed={bOn} onClick={() => onPick(v)}>{s}</button>)}
    </div>
  )
}

// aDefault: waktu yang menyala di matrix akun, untuk jenis tanggal ini
function Hint({ vCover, aDefault }) {
  const { t, sLang } = usePrefs()
  if (!isValidEnd(vCover.sEnd)) return null
  const day = (s) => formatDate(`${s}T00:00`, sLang)
  const aDays = slotsFor(vCover.bMonth).filter((s) => (vCover.aRemind ?? aDefault).includes(s)).map((s) => slotDay(vCover.sEnd, s))
  const aNext = aDays.filter((s) => s > todayText())
  return (
    <p role="status" className="cover-hint">
      {aNext.length ? t('remindOn', { d: aNext.map(day).join(', ') }) : t(aDays.length ? 'remindPast' : 'remindNone')}
      {vCover.bMonth && ` ${t('monthNote')}`}
    </p>
  )
}

export default function CoverFields({ vCover, vPrefs, sBought, bMany, onChange, onRemove }) {
  const { t, sLang } = usePrefs()
  const sId = useId()
  const set = (v) => onChange({ ...vCover, ...v })
  // Bulan dan tahun dipilih satu per satu; yang belum dipilih ditulis sebagai tanda hubung
  const [, sYear = '', sMonth = ''] = /^(\d{4}|----)-(\d\d|--)/.exec(vCover.sEnd)?.map((s) => s.replace(/^-+$/, '')) ?? []
  const aYears = [...new Set([...Array.from({ length: 32 }, (_, i) => nYEAR - 5 + i), ...(Number(sYear) ? [Number(sYear)] : [])])].sort()
  const setMonth = (pYear, pMonth) => set({ sEnd: `${pYear || '----'}-${pMonth || '--'}` })
  const setMode = (pMonth) => {
    if (pMonth === vCover.bMonth) return
    set({ bMonth: pMonth, sEnd: pMonth ? vCover.sEnd.slice(0, 7) : '', aRemind: vCover.aRemind?.filter((s) => slotsFor(pMonth).includes(s)) ?? null })
  }
  const aDefault = vPrefs?.[vCover.bMonth ? 'WMONTH' : 'WDATE'] ?? []
  const toggle = (s) => set({ aRemind: vCover.aRemind.includes(s) ? vCover.aRemind.filter((x) => x !== s) : [...vCover.aRemind, s] })
  return (
    <fieldset className="cover">
      <div className="flex items-start justify-between gap-2">
        <legend className="contents"><b className="font-semibold">{t('coverEnds')} <span className="text-danger" aria-hidden="true">*</span></b></legend>
        {bMany && <IconButton sIcon="trash" sLabel={t('coverRemove')} className="-my-2 -mr-2 text-danger" onClick={onRemove} />}
      </div>
      {bMany && <Field sLabel={t('coverFor')} placeholder={t('coverForHint')} maxLength={60} value={vCover.sLabel} onChange={(e) => set({ sLabel: e.target.value })} />}
      <Seg sLabel={t('coverEnds')} aOptions={[[false, t('modeDate'), !vCover.bMonth], [true, t('modeMonth'), vCover.bMonth]]} onPick={setMode} />
      {vCover.bMonth ? (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${sId}m`} className="font-medium">{t('month')}</label>
            <select id={`${sId}m`} required className="field-input mt-1.5" value={sMonth} onChange={(e) => setMonth(sYear, e.target.value)}>
              <option value="" disabled>{t('pick')}</option>
              {monthNames(sLang).map((s, i) => <option key={s} value={String(i + 1).padStart(2, '0')}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${sId}y`} className="font-medium">{t('year')}</label>
            <select id={`${sId}y`} required className="field-input mt-1.5" value={sYear} onChange={(e) => setMonth(e.target.value, sMonth)}>
              <option value="" disabled>{t('pick')}</option>
              {aYears.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      ) : (
        <div>
          <Field sLabel={t('coverEndsOn')} type="date" min="1990-01-01" max="2100-12-31" required value={vCover.sEnd} onChange={(e) => set({ sEnd: e.target.value })} />
          {sBought && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              {t('fromBought')}
              {aLENGTHS.map((n) => <button key={n} type="button" className="chip chip-sm" onClick={() => set({ sEnd: addMonths(sBought, n) })}>{n < 12 ? t('plusMonths', { n }) : t('plusYears', { n: n / 12 })}</button>)}
            </p>
          )}
        </div>
      )}
      <div className="space-y-2">
        <p className="font-medium">{t('remindMe')}</p>
        <Seg sLabel={t('remindMe')} aOptions={[[false, t('remindDefault'), !vCover.aRemind], [true, t('remindOwn'), Boolean(vCover.aRemind)]]} onPick={(b) => set({ aRemind: b ? (vCover.aRemind ?? aDefault) : null })} />
        {vCover.aRemind && (
          <div className="chips">
            {slotsFor(vCover.bMonth).map((s) => <button key={s} type="button" className="chip" aria-pressed={vCover.aRemind.includes(s)} onClick={() => toggle(s)}>{slotLabel(s, t, vCover.bMonth)}</button>)}
          </div>
        )}
      </div>
      <Hint vCover={vCover} aDefault={aDefault} />
    </fieldset>
  )
}
