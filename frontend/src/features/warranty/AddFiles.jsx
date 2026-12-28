// Menambah file ke satu barang: pilih jenisnya dulu, lalu filenya. Semua file yang dipilih mendapat jenis itu.
import { useRef } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { sACCEPT } from '../vault/uploadFiles.js'
import { aDOC_TYPES } from './warrantyDates.js'

export default function AddFiles({ bDisabled, sTestId, onPick }) {
  const { t } = usePrefs()
  const vPick = useRef(null)
  const sType = useRef('OTHER')
  const open = (s) => {
    sType.current = s
    vPick.current.click()
  }
  return (
    <div role="group" aria-label={t('addFile')} className="chips">
      {aDOC_TYPES.map((s) => <button key={s} type="button" className="chip chip-sm" disabled={bDisabled} onClick={() => open(s)}>+ {t(`doc${s}`)}</button>)}
      <input ref={vPick} type="file" multiple hidden accept={sACCEPT} data-testid={sTestId} onChange={(e) => (onPick([...e.target.files], sType.current), (e.target.value = ''))} />
    </div>
  )
}
