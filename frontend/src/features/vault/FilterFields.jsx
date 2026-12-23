// Isian filter yang dipakai bersama oleh panel Filter dan judul kolom
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Field } from '../../shared/ui.jsx'
import { aKINDS, aSIZES } from './browseRules.js'

export function DateFields({ vFilter, setFilter, sSince }) {
  const { t } = usePrefs()
  return (
    <>
      <Field sLabel={sSince ?? t('since')} type="date" value={vFilter.since} max={vFilter.until || undefined} onChange={(e) => setFilter({ since: e.target.value })} />
      <Field sLabel={t('until')} type="date" value={vFilter.until} min={vFilter.since || undefined} onChange={(e) => setFilter({ until: e.target.value })} />
    </>
  )
}

export function KindPills({ vFilter, setFilter, vCounts }) {
  const { t } = usePrefs()
  return (
    <div className="chips">
      {aKINDS.map(([s, sIcon]) => (
        <button key={s} type="button" aria-pressed={vFilter.kind === s} onClick={() => setFilter({ kind: s })} className="chip">
          {s && <Icon sName={sIcon} className="icon-sm" />}
          {t(`kind${s || 'All'}`)} <span className="chip-count">({vCounts[s]})</span>
        </button>
      ))}
      <button type="button" aria-pressed={vFilter.sensitive} onClick={() => setFilter({ sensitive: !vFilter.sensitive })} className="chip chip-soft">
        <Icon sName="shield" className="icon-sm" />
        {t('sensitive')} <span className="chip-count">({vCounts.sensitive})</span>
      </button>
    </div>
  )
}

export function SizeSelect({ vFilter, setFilter }) {
  const { t } = usePrefs()
  return (
    <label className="block">
      <span className="font-medium">{t('size')}</span>
      <select className="field-input mt-1.5" value={vFilter.size} onChange={(e) => setFilter({ size: e.target.value })}>
        {aSIZES.map((s) => <option key={s} value={s}>{t(`size${s || 'All'}`)}</option>)}
      </select>
    </label>
  )
}
