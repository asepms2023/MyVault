// =========================
// DI ATAS TABEL: pencarian + "Filter & urutkan" (HP, atau tampilan kotak di laptop), dan label filter yang aktif
// vSearch: { sText, setText, sHint } bila pencariannya di luar tabel; tanpa itu memakai kolom teks pertama.
// =========================
import { useState } from 'react'
import Icon from '../Icon.jsx'
import Modal from '../Modal.jsx'
import { usePrefs } from '../PrefsContext.jsx'
import { Button, TextButton } from '../ui.jsx'
import { chipText, sortNames } from './chipText.js'
import { DateRange } from './ColHead.jsx'

export function FilterSheet({ vTable, onClose, children }) {
  const { t } = usePrefs()
  const { aCols, vF } = vTable
  const aSorts = aCols.filter((c) => !c.bNoSort).flatMap((c) => sortNames(c, t).map((s, i) => ({ sKey: c.sKey, sDir: i ? 'desc' : 'asc', sLabel: c.aSortNames || c.sKind === 'date' ? s : `${c.sLabel}: ${s}` })))
  const pick = (pCol, pValue) => {
    const aOld = vF.vCols[pCol.sKey]?.aSel ?? []
    const aSel = aOld.includes(pValue) ? aOld.filter((v) => v !== pValue) : [...aOld, pValue]
    vTable.setCol(pCol.sKey, aSel.length ? { aSel } : null)
  }
  return (
    <Modal sTitle={t('filterSort')} sClass="sheet-box" onClose={onClose}>
      <div className="space-y-5">
        <section>
          <h3 className="sheet-label">{t('sort')}</h3>
          <div className="chips">
            {aSorts.map((v) => {
              const bOn = vF.vSort?.sKey === v.sKey && vF.vSort.sDir === v.sDir
              return <button key={v.sKey + v.sDir} type="button" aria-pressed={bOn} className="chip" onClick={() => vTable.setSort(bOn ? null : { sKey: v.sKey, sDir: v.sDir })}>{v.sLabel}</button>
            })}
          </div>
        </section>
        {aCols.filter((c) => c.sKind === 'list' || c.sKind === 'date').map((c) => (
          <section key={c.sKey}>
            <h3 className="sheet-label">{c.sLabel}</h3>
            {c.sKind === 'date' ? <DateRange vF={vF.vCols[c.sKey]} onChange={(v) => vTable.setCol(c.sKey, v)} /> : (
              <div className="chips">
                {vTable.values(c).map(([v, s, n]) => <button key={String(v)} type="button" aria-pressed={Boolean(vF.vCols[c.sKey]?.aSel?.includes(v))} className="chip" onClick={() => pick(c, v)}>{s} <span className="chip-count">{n}</span></button>)}
              </div>
            )}
          </section>
        ))}
        {children}
      </div>
      <div className="modal-foot two">
        <Button sKind="plain" onClick={vTable.clear}>{t('resetFilter')}</Button>
        <Button onClick={onClose}>{t('showRows', { n: vTable.aOut.length })}</Button>
      </div>
    </Modal>
  )
}

export function Chips({ vTable, children }) {
  const { t, sLang } = usePrefs()
  const { aOn, aCols, vF } = vTable
  const vSorted = aCols.find((c) => c.sKey === vF.vSort?.sKey)
  if (!aOn.length && !vSorted && !children) return null
  return (
    <div className="applied">
      {children}
      {aOn.map((c) => {
        const s = `${c.sLabel}: ${chipText(c, vF.vCols[c.sKey], t, sLang)}`
        return <button key={c.sKey} type="button" aria-label={t('removeFilter', { name: s })} onClick={() => vTable.setCol(c.sKey, null)} className="applied-chip"><span className="truncate">{s}</span> <Icon sName="close" className="icon-xs" /></button>
      })}
      {vSorted && (
        <button type="button" aria-label={t('sortOff')} title={t('sortOff')} onClick={() => vTable.setSort(null)} className="applied-chip">
          <span className="truncate">{t('sort')}: {vSorted.sLabel}</span> <Icon sName={vF.vSort.sDir === 'asc' ? 'arrow-up' : 'arrow-down'} className="icon-xs" /> <Icon sName="close" className="icon-xs" />
        </button>
      )}
      {aOn.length > 0 && <span className="text-sm text-muted">{t('showing', { n: vTable.aOut.length, m: vTable.nRows })}</span>}
      {(aOn.length > 0 || vSorted) && <TextButton className="ml-auto" onClick={vTable.clear}>{t('resetFilter')}</TextButton>}
    </div>
  )
}

export function FilterButton({ vTable, children, className = '' }) {
  const { t } = usePrefs()
  const [bOpen, setOpen] = useState(false)
  const n = vTable.aOn.length
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={`btn btn-plain btn-icon ${n ? 'on' : ''} ${className}`}>
        <Icon sName="filter" /> {t('filterSort')} {n > 0 && <span className="badge">{n}</span>}
      </button>
      {bOpen && <FilterSheet vTable={vTable} onClose={() => setOpen(false)}>{children}</FilterSheet>}
    </>
  )
}

export default function TableTools({ vTable, vSearch, sHint, vExtra, vChips }) {
  const { t } = usePrefs()
  const vText = vTable.aCols.find((c) => c.sKind === 'text')
  const sText = vSearch ? vSearch.sText : vTable.vF.vCols[vText.sKey]?.sText ?? ''
  const change = (s) => (vSearch ? vSearch.setText(s) : vTable.setCol(vText.sKey, { sText: s }))
  return (
    <>
      <div className="toolbar phone-only">
        <div className="search">
          <Icon sName="search" />
          <input type="search" className="field-input" aria-label={sHint ?? t('search')} placeholder={sHint ?? t('search')} value={sText} onChange={(e) => change(e.target.value)} />
        </div>
        <FilterButton vTable={vTable}>{vExtra}</FilterButton>
      </div>
      <Chips vTable={vTable}>{vChips}</Chips>
    </>
  )
}
