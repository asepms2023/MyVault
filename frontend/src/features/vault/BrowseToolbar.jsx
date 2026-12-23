// Pencarian, filter, dan urutan untuk Berkas Saya, Berkas Bersama, dan isi folder
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { sNO_SORT, vNO_FILTER, vSORTS } from './browseRules.js'
import filterChips from './filterChips.js'
import { DateFields, KindPills, SizeSelect } from './FilterFields.jsx'
import Toolbar from './Toolbar.jsx'

export default function BrowseToolbar({ sText, setText, vFilter, setFilter, sSort, setSort, vCounts, vEnd }) {
  const { t, sLang } = usePrefs()
  const vFields = { vFilter, setFilter }
  return (
    <Toolbar {...{ sText, setText, sSort, setSort, vEnd }} sHint={t('searchHint')} aChips={filterChips(vFilter, setFilter, t, sLang)} onReset={() => setFilter(vNO_FILTER)} aSorts={Object.keys(vSORTS).filter((s) => s !== sNO_SORT).map((s) => [s, t(s)])}>
      <KindPills {...vFields} vCounts={vCounts} />
      <div className="filter-fields">
        <DateFields {...vFields} />
        <SizeSelect {...vFields} />
      </div>
      <label className="check-row">
        <input type="checkbox" checked={vFilter.all} onChange={(e) => setFilter({ all: e.target.checked })} />
        {t('allFolders')}
      </label>
    </Toolbar>
  )
}
