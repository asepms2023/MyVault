import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { TextButton } from '../../shared/ui.jsx'
import usePop from '../../shared/usePop.js'
import { sNO_SORT } from './browseRules.js'

// Judul kolom yang membuka pilihan urutan dan filter. aSorts: [naik, turun]; vNames: teks urutan pengganti
export default function Column({ sLabel, aSorts = [], vNames = {}, sSort, setSort, bFiltered, onOff, children }) {
  const { t } = usePrefs()
  const { bOpen, setOpen, vBox } = usePop()
  const nSort = aSorts.indexOf(sSort)
  return (
    <div ref={vBox} className="col">
      <button type="button" aria-expanded={bOpen} onClick={() => setOpen((b) => !b)} className={`col-btn ${nSort >= 0 || bFiltered ? 'on' : ''}`}>
        {sLabel}
        {nSort >= 0 && <Icon sName={nSort ? 'arrow-down' : 'arrow-up'} className="icon-sm" />}
        {bFiltered && <Icon sName="filter" className="icon-sm" />}
        {nSort < 0 && !bFiltered && <Icon sName="down" className="icon-sm" />}
      </button>
      {bOpen && (
        <div role="group" aria-label={sLabel} className="col-pop">
          {aSorts.map((s) => (
            <button key={s} type="button" aria-pressed={s === sSort} onClick={() => (setSort(s === sSort ? sNO_SORT : s), setOpen(false))} className="menu-item">
              {vNames[s] ?? t(s)} {s === sSort && <Icon sName="check" className="icon-sm ml-auto" />}
            </button>
          ))}
          {nSort >= 0 && (
            <button type="button" className="menu-item" onClick={() => (setSort(sNO_SORT), setOpen(false))}>
              <Icon sName="close" /> {t('sortOff')}
            </button>
          )}
          <form className={`col-filter ${aSorts.length ? 'line' : ''}`} onSubmit={(e) => (e.preventDefault(), setOpen(false))}>
            {children}
            {bFiltered && <TextButton className="justify-self-start" onClick={() => (onOff(), setOpen(false))}>{t('filterOff')}</TextButton>}
          </form>
        </div>
      )}
    </div>
  )
}
