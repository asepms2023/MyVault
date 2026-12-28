// Kaki tabel: jumlah baris, tampilkan lebih banyak, sebelumnya, berikutnya
import IconButton from '../IconButton.jsx'
import { usePrefs } from '../PrefsContext.jsx'
import { Button } from '../ui.jsx'
import { aSIZES } from './useTable.js'

export default function Pager({ nAll, nFrom, nTo, nSize, setSize, more, prev, next }) {
  const { t } = usePrefs()
  if (!nAll) return null
  const nMore = Math.min(nSize, nAll - nTo)
  return (
    <div className="pager-foot">
      {nAll > aSIZES[0] && (
        <label className="flex items-center gap-2">{t('rowsShown')}
          <select value={nSize} onChange={(e) => setSize(Number(e.target.value))} className="rows-pick">{aSIZES.map((n) => <option key={n}>{n}</option>)}</select>
        </label>
      )}
      {nMore > 0 && <Button sKind="plain" className="btn-sm" onClick={more}>{t('showMore', { n: nMore })}</Button>}
      <span className="ml-auto tabular-nums">{t('rowsOf', { a: nFrom + 1, b: nTo, c: nAll })}</span>
      {(nFrom > 0 || nTo < nAll) && (
        <span className="flex gap-1">
          <IconButton sIcon="left" sLabel={t('prevPage')} disabled={!nFrom} onClick={prev} />
          <IconButton sIcon="right" sLabel={t('nextPage')} disabled={nTo >= nAll} onClick={next} />
        </span>
      )}
    </div>
  )
}
