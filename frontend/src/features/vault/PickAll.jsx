// Kotak "pilih semua" di judul tabel
import { usePrefs } from '../../shared/PrefsContext.jsx'

export default function PickAll({ nPicked, nAll, onAll, onClear }) {
  const { t } = usePrefs()
  return (
    <label className="item-check">
      <input
        type="checkbox"
        aria-label={t('selectAll')}
        disabled={!nAll}
        checked={nAll > 0 && nPicked === nAll}
        ref={(v) => {
          if (v) v.indeterminate = nPicked > 0 && nPicked < nAll
        }}
        onChange={() => (nPicked === nAll ? onClear() : onAll())}
      />
    </label>
  )
}
