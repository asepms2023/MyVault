// =========================
// JUDUL KOLOM (laptop): pilih semua, serta urutkan dan filter per kolom
// =========================
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Field } from '../../shared/ui.jsx'
import Column from './Column.jsx'
import { DateFields, SizeSelect } from './FilterFields.jsx'
import PickAll from './PickAll.jsx'

export default function ListHead({ sSort, setSort, vFilter, setFilter, nPicked, nAll, onAll, onClear }) {
  const { t } = usePrefs()
  const vSort = { sSort, setSort }
  const vFields = { vFilter, setFilter }
  return (
    <div className="list-head">
      <PickAll {...{ nPicked, nAll, onAll, onClear }} />
      <div className="cols">
        <Column sLabel={t('colName')} aSorts={['sortName', 'sortNameDesc']} {...vSort} bFiltered={Boolean(vFilter.name)} onOff={() => setFilter({ name: '' })}>
          <Field sLabel={t('nameHas')} value={vFilter.name} onChange={(e) => setFilter({ name: e.target.value })} />
        </Column>
        <Column sLabel={t('updated')} aSorts={['sortDateOld', 'sortDate']} {...vSort} bFiltered={Boolean(vFilter.since || vFilter.until)} onOff={() => setFilter({ since: '', until: '' })}>
          <DateFields {...vFields} />
        </Column>
        <Column sLabel={t('size')} aSorts={['sortSizeSmall', 'sortSize']} {...vSort} bFiltered={Boolean(vFilter.size)} onOff={() => setFilter({ size: '' })}>
          <SizeSelect {...vFields} />
        </Column>
        <Column sLabel={t('colSafety')} bFiltered={vFilter.sensitive} onOff={() => setFilter({ sensitive: false })}>
          <label className="check-row">
            <input type="checkbox" checked={vFilter.sensitive} onChange={(e) => setFilter({ sensitive: e.target.checked })} />
            {t('onlySensitive')}
          </label>
        </Column>
      </div>
    </div>
  )
}
