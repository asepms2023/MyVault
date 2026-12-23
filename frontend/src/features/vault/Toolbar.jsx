// =========================
// PENCARIAN, FILTER, URUTKAN + label filter yang sedang aktif
// =========================
import { useEffect, useRef, useState } from 'react'
import Icon from '../../shared/Icon.jsx'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { TextButton } from '../../shared/ui.jsx'
import { sNO_SORT } from './browseRules.js'

// aChips: { sKey, sLabel, onRemove }; aSorts: [kunci, teks]; vEnd: tombol di ujung kanan; children: isi panel Filter
export default function Toolbar({ sText, setText, sHint, aChips, onReset, sSort, setSort, aSorts, vEnd, children }) {
  const { t } = usePrefs()
  const [bOpen, setOpen] = useState(false)
  const vInput = useRef(null)

  useEffect(() => {
    const key = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k' || document.querySelector('.modal')) return
      e.preventDefault()
      vInput.current?.focus()
      vInput.current?.select()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  const sSorted = aSorts.find(([s]) => s === sSort)?.[1]

  return (
    <>
      <div className="toolbar">
        <div className="search">
          <Icon sName="search" />
          <input ref={vInput} type="search" className="field-input" aria-label={t('search')} placeholder={sHint} value={sText} onChange={(e) => setText(e.target.value)} />
          {!sText && <kbd className="laptop-only">Ctrl K</kbd>}
        </div>
        <button type="button" aria-expanded={bOpen} onClick={() => setOpen((b) => !b)} className={`btn btn-plain flex items-center gap-2 ${aChips.length ? 'on' : ''}`}>
          <Icon sName="filter" /> {t('filter')}
          {aChips.length > 0 && <span className="badge">{t('nActive', { n: aChips.length })}</span>}
        </button>
        <PopMenu
          sClass="sort"
          fnButton={(vProps) => (
            <button type="button" aria-label={!sSorted ? t('sort') : `${t('sort')}: ${sSorted}`} {...vProps} className="btn btn-plain flex items-center gap-2">
              <Icon sName="sort" /> <span className="truncate">{sSorted ?? t('sort')}</span> <Icon sName="down" className="icon-sm ml-auto" />
            </button>
          )}
          aItems={[
            ...aSorts.map(([s, sLabel]) => ({ sLabel, bChecked: s === sSort, onPick: () => setSort(s) })),
            ...(!sSorted ? [] : [{ sIcon: 'close', sLabel: t('sortOff'), onPick: () => setSort(sNO_SORT) }]),
          ]}
        />
        {vEnd}
      </div>

      {bOpen && <div className="card filter-panel">{children}</div>}

      {aChips.length > 0 && (
        <div className="applied">
          <span className="text-muted laptop-only">{t('applied')}</span>
          {aChips.map((v) => (
            <button key={v.sKey} type="button" aria-label={t('removeFilter', { name: v.sLabel })} onClick={v.onRemove} className="applied-chip">
              <span className="truncate">{v.sLabel}</span> <Icon sName="close" className="icon-sm" />
            </button>
          ))}
          <TextButton onClick={onReset}>{t('resetFilter')}</TextButton>
        </div>
      )}
    </>
  )
}
