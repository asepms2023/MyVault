// =========================
// AKTIVITAS: milik sendiri + semua perubahan di Berkas Bersama
// Pencarian, filter, dan urutan dikerjakan server karena daftarnya dimuat per 50 baris.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { sNO_SORT } from './browseRules.js'
import Column from './Column.jsx'
import { dateLabel } from './filterChips.js'
import { DateFields } from './FilterFields.jsx'
import Toolbar from './Toolbar.jsx'

const vICONS = {
  UPLOADED: 'upload', REPLACED: 'upload', DOWNLOADED: 'download', OPENED: 'eye', FOLDER_CREATED: 'folder', RENAMED: 'edit', MOVED: 'move', COPIED: 'copy', TRASHED: 'trash', PURGED: 'trash', RESTORED: 'restore',
  DEVICE_TRUSTED: 'devices', DEVICE_REVOKED: 'logout', PIN_LOCKED: 'warning', PASSWORD_LOCKED: 'warning', LOGIN: 'user', REGISTERED: 'user', MAIL_ON: 'bell', MAIL_OFF: 'bell',
  SHARED: 'share', SHARE_ADDED: 'share', SHARE_EXTENDED: 'share', SHARE_ENDED: 'clock', SHARE_SHOWN: 'eye', SHARE_HIDDEN: 'eye-off',
}
const vNONE = { q: '', who: '', kind: '', since: '', until: '' }
const vKIND = { '': 'actAll', VAULT: 'actVault', ACCOUNT: 'actAccount' }

// aOptions: [[nilai, teks]]
function Choice({ sLabel, aOptions, sValue, onChange }) {
  return (
    <label className="block">
      <span className="font-medium">{sLabel}</span>
      <select className="field-input mt-1.5" value={sValue} onChange={(e) => onChange(e.target.value)}>
        {aOptions.map(([s, sText]) => <option key={s} value={s}>{sText}</option>)}
      </select>
    </label>
  )
}

export default function ActivityPage() {
  const { t, sLang } = usePrefs()
  const { bBusy, sError, run, runLoad } = useAction()
  const [aItems, setItems] = useState(null)
  const [aPeople, setPeople] = useState([])
  const [bMore, setMore] = useState(false)
  const [vFilter, setFilterAll] = useState(vNONE)
  const [sText, setText] = useState('')
  const [sSort, setSort] = useState(sNO_SORT)
  const setFilter = useCallback((pChange) => setFilterAll((v) => ({ ...v, ...pChange })), [])

  useEffect(() => {
    const iTimer = setTimeout(() => setFilterAll((v) => (v.q === sText.trim() ? v : { ...v, q: sText.trim() })), 300)
    return () => clearTimeout(iTimer)
  }, [sText])

  useEffect(() => {
    runLoad(async () => setPeople(await apiFetch('/account/people')))
  }, [runLoad])

  const load = useCallback(async (pCursor) => {
    const vParams = new URLSearchParams(Object.entries({ ...vFilter, cursor: pCursor, oldest: sSort === 'sortDateOld' }).filter(([, v]) => v))
    return apiFetch(`/vault/activity?${vParams}`)
  }, [vFilter, sSort])
  useEffect(() => {
    let bGone = false // jawaban filter lama yang datang terlambat diabaikan
    runLoad(async () => {
      const v = await load()
      if (bGone) return
      setItems(v.Items)
      setMore(v.More)
    })
    return () => {
      bGone = true
    }
  }, [load, runLoad])
  const more = () => run(async () => {
    const v = await load(aItems[aItems.length - 1].Id)
    setItems((a) => [...a, ...v.Items])
    setMore(v.More)
  })

  const vNames = { sortDate: t('actNew'), sortDateOld: t('actOld') }
  const vSort = { sSort, setSort }
  const bDate = Boolean(vFilter.since || vFilter.until)
  const aWho = [['', t('whoAll')], ['me', t('whoMe')], ...aPeople.map((v) => [String(v.Id), v.Name])]
  const vWho = <Choice sLabel={t('byWho')} aOptions={aWho} sValue={vFilter.who} onChange={(s) => setFilter({ who: s })} />
  const vKind = <Choice sLabel={t('actKind')} aOptions={Object.entries(vKIND).map(([s, sKey]) => [s, t(sKey)])} sValue={vFilter.kind} onChange={(s) => setFilter({ kind: s })} />
  const vDates = <DateFields vFilter={vFilter} setFilter={setFilter} sSince={t('dateFrom')} />
  const aChips = [
    vFilter.who && { sKey: 'who', sLabel: aWho.find(([s]) => s === vFilter.who)?.[1], onRemove: () => setFilter({ who: '' }) },
    vFilter.kind && { sKey: 'kind', sLabel: t(vKIND[vFilter.kind]), onRemove: () => setFilter({ kind: '' }) },
    bDate && { sKey: 'date', sLabel: dateLabel(vFilter, t, sLang), onRemove: () => setFilter({ since: '', until: '' }) },
  ].filter(Boolean)
  const bNarrowed = aChips.length > 0 || Boolean(vFilter.q)

  return (
    <>
      <h1 className="title-page laptop-only">{t('activity')}</h1>
      <p className="mt-1 text-muted">{t('activityHint')}</p>
      <Toolbar {...vSort} {...{ sText, setText, aChips }} sHint={t('searchActivity')} onReset={() => (setFilterAll(vNONE), setText(''))} aSorts={[['sortDate', vNames.sortDate], ['sortDateOld', vNames.sortDateOld]]}>
        <div className="filter-fields">{vWho}{vKind}{vDates}</div>
      </Toolbar>
      <div className="mt-4"><Notice>{sError}</Notice></div>
      {aItems && (aItems.length > 0 || bNarrowed) && (
        <div className="card items in-activity">
          <div className="list-head">
            <div className="cols">
              <Column sLabel={t('activity')} {...vSort} bFiltered={Boolean(vFilter.who || vFilter.kind)} onOff={() => setFilter({ who: '', kind: '' })}>{vWho}{vKind}</Column>
              <Column sLabel={t('colName')} {...vSort} bFiltered={Boolean(sText)} onOff={() => setText('')}>
                <Field sLabel={t('nameHas')} value={sText} onChange={(e) => setText(e.target.value)} />
              </Column>
              <Column sLabel={t('colDate')} aSorts={['sortDateOld', 'sortDate']} vNames={vNames} {...vSort} bFiltered={bDate} onOff={() => setFilter({ since: '', until: '' })}>{vDates}</Column>
            </div>
          </div>
          {aItems.length > 0 ? (
            <ul>
              {aItems.map((v) => (
                <li key={v.Id} className="item activity-item">
                  <span className="activity-what">
                    <Icon sName={vICONS[v.Action] ?? 'shield'} className={`icon shrink-0 ${vICONS[v.Action] === 'warning' ? 'text-danger' : 'text-muted'}`} />
                    <span className="min-w-0 break-words"><b className="font-semibold">{v.Mine ? t('you') : v.Who}</b> {t(`a${v.Action}`)}</span>
                  </span>
                  <span className="activity-name">
                    {v.Name && <b className="font-semibold">{v.Name}</b>}
                    {v.Old && <span className="block text-sm text-muted">{t('oldName', { name: v.Old })}</span>}
                    {v.Shared && <span className="block text-sm text-muted">{t('titleShared')}</span>}
                  </span>
                  <span className="activity-date">{formatDate(v.At, sLang, true)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-muted">{t('noResult')}</p>
          )}
        </div>
      )}
      {aItems?.length === 0 && !bNarrowed && <p className="py-10 text-center text-muted">{t('activityEmpty')}</p>}
      {bMore && <div className="mt-4 text-center"><Button sKind="plain" bBusy={bBusy} onClick={more}>{t('loadMore')}</Button></div>}
    </>
  )
}
