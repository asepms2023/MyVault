// =========================
// JUDUL KOLOM (laptop): klik nama = urutkan (naik, turun, mati); klik corong = filter kolom itu
// =========================
import { useState } from 'react'
import Icon from '../Icon.jsx'
import { usePrefs } from '../PrefsContext.jsx'
import { Button, Field, TextButton } from '../ui.jsx'
import usePop from '../usePop.js'
import { sortNames } from './chipText.js'
import { isOn } from './tableRules.js'

function ListPick({ aValues, vDraft, setDraft }) {
  const { t } = usePrefs()
  const [sFind, setFind] = useState('')
  const aSeen = aValues.filter(([, s]) => s.toLowerCase().includes(sFind.trim().toLowerCase()))
  const aSel = vDraft.aSel ?? aValues.map(([v]) => v)
  const bAll = aSeen.length > 0 && aSeen.every(([v]) => aSel.includes(v))
  const pick = (pSel) => setDraft({ aSel: pSel })
  const all = () => pick(bAll ? aSel.filter((v) => !aSeen.some(([x]) => x === v)) : [...new Set([...aSel, ...aSeen.map(([v]) => v)])])
  return (
    <>
      {aValues.length > 7 && <input type="search" className="field-input" aria-label={t('searchValues')} placeholder={t('searchValues')} value={sFind} onChange={(e) => setFind(e.target.value)} />}
      <div className="pick-list">
        <label className="check-row font-semibold"><input type="checkbox" checked={bAll} onChange={all} />{t('pickAll')}</label>
        {aSeen.map(([v, s, n]) => (
          <label key={String(v)} className="check-row">
            <input type="checkbox" checked={aSel.includes(v)} onChange={() => pick(aSel.includes(v) ? aSel.filter((x) => x !== v) : [...aSel, v])} />
            <span className="min-w-0 flex-1 truncate">{s}</span><span className="text-muted tabular-nums">{n}</span>
          </label>
        ))}
      </div>
    </>
  )
}

export function DateRange({ vF = {}, onChange }) {
  const { t } = usePrefs()
  return (
    <div className="date-range">
      <Field sLabel={t('sinceDay')} type="date" value={vF.sSince ?? ''} max={vF.sUntil || undefined} onChange={(e) => onChange({ ...vF, sSince: e.target.value })} />
      <Field sLabel={t('untilDay')} type="date" value={vF.sUntil ?? ''} min={vF.sSince || undefined} onChange={(e) => onChange({ ...vF, sUntil: e.target.value })} />
    </div>
  )
}

export default function ColHead({ vTable, sKey }) {
  const { t } = usePrefs()
  const { bOpen, setOpen, vBox } = usePop()
  const [vDraft, setDraft] = useState({})
  const vCol = vTable.aCols.find((c) => c.sKey === sKey)
  const vF = vTable.vF.vCols[sKey]
  const { vSort } = vTable.vF
  const sDir = vSort?.sKey === sKey ? vSort.sDir : ''
  const aNames = sortNames(vCol, t)
  const cycle = () => vTable.setSort(!sDir ? { sKey, sDir: 'asc' } : sDir === 'asc' ? { sKey, sDir: 'desc' } : null)
  const toggle = () => (setDraft(vF ?? {}), setOpen((b) => !b))
  const aValues = bOpen && vCol.sKind === 'list' ? vTable.values(vCol) : []
  const apply = (e) => {
    e?.preventDefault()
    // Semua dicentang = tanpa filter
    const bEvery = vCol.sKind === 'list' && (!vDraft.aSel || aValues.every(([v]) => vDraft.aSel.includes(v)))
    vTable.setCol(sKey, bEvery ? null : vDraft)
    setOpen(false)
  }
  return (
    <div ref={vBox} className="col">
      {vCol.bNoSort ? <span className="col-plain">{vCol.sLabel}</span> : (
        <button type="button" onClick={cycle} aria-label={`${t('sort')}: ${vCol.sLabel}${sDir ? `, ${aNames[sDir === 'asc' ? 0 : 1]}` : ''}`} title={t('sort')} className={`col-btn ${sDir ? 'on' : ''}`}>
          <span className="truncate">{vCol.sLabel}</span><Icon sName={sDir === 'asc' ? 'arrow-up' : sDir === 'desc' ? 'arrow-down' : 'sort'} className="icon-xs" />
        </button>
      )}
      {vCol.sKind && (
        <button type="button" onClick={toggle} aria-expanded={bOpen} aria-label={t('filterOf', { name: vCol.sLabel })} title={t('filterOf', { name: vCol.sLabel })} className={`col-funnel ${isOn(vF) ? 'on' : ''}`}>
          <Icon sName="filter" className="icon-xs" />
        </button>
      )}
      {bOpen && (
        <form role="group" aria-label={vCol.sLabel} className="col-pop" onSubmit={apply}>
          {!vCol.bNoSort && ['asc', 'desc'].map((s, i) => (
            <button key={s} type="button" aria-pressed={s === sDir} onClick={() => (vTable.setSort(s === sDir ? null : { sKey, sDir: s }), setOpen(false))} className="menu-item">
              <Icon sName={s === 'asc' ? 'arrow-up' : 'arrow-down'} /> {aNames[i]}
            </button>
          ))}
          <div className="col-filter">
            {vCol.sKind === 'list' && <ListPick {...{ aValues, vDraft, setDraft }} />}
            {vCol.sKind === 'text' && <Field sLabel={t('nameHas')} type="search" autoFocus value={vDraft.sText ?? ''} onChange={(e) => setDraft({ sText: e.target.value })} />}
            {vCol.sKind === 'date' && <DateRange vF={vDraft} onChange={setDraft} />}
            <div className="flex items-center justify-end gap-2">
              {isOn(vF) && <TextButton className="mr-auto" onClick={() => (vTable.setCol(sKey, null), setOpen(false))}>{t('filterOff')}</TextButton>}
              <Button sKind="plain" className="btn-sm" onClick={() => setOpen(false)}>{t('cancel')}</Button>
              <Button type="submit" className="btn-sm" disabled={vDraft.aSel?.length === 0}>OK</Button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
