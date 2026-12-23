// =========================
// PRATINJAU EXCEL (.xlsx): nilai sel per lembar, tanpa warna dan rumus. Diolah sepenuhnya di browser.
// =========================
import readSheets from 'read-excel-file/browser'
import { useEffect, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'

const nMAX_ROWS = 500
const show = (v, pLang) => (v instanceof Date ? v.toLocaleDateString(pLang === 'EN' ? 'en-GB' : 'id-ID', { timeZone: 'UTC' }) : typeof v === 'number' ? v.toLocaleString(pLang === 'EN' ? 'en-GB' : 'id-ID', { maximumFractionDigits: 6 }) : String(v ?? ''))

export default function SheetView({ vBlob }) {
  const { t, sLang } = usePrefs()
  const [aSheets, setSheets] = useState(null)
  const [nSheet, setSheet] = useState(0)
  const [bError, setError] = useState(false)
  useEffect(() => {
    let bGone = false
    readSheets(vBlob).then((a) => !bGone && setSheets(a), () => !bGone && setError(true))
    return () => {
      bGone = true
    }
  }, [vBlob])
  if (bError) return <p className="preview-note">{t('noPreview')}</p>
  if (!aSheets) return <p className="preview-note">{t('opening')}</p>
  const aRows = aSheets[nSheet]?.data ?? []
  return (
    <>
      {aSheets.length > 1 && (
        <div className="chips p-3">
          {aSheets.map((v, i) => <button key={v.sheet} type="button" aria-pressed={i === nSheet} onClick={() => setSheet(i)} className="chip">{v.sheet}</button>)}
        </div>
      )}
      <div className="sheet">
        <table>
          <tbody>
            {aRows.slice(0, nMAX_ROWS).map((aRow, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {aRow.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{show(v, sLang)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="preview-foot">{aRows.length > nMAX_ROWS ? t('sheetMore', { n: nMAX_ROWS, m: aRows.length }) : t('sheetNote')}</p>
    </>
  )
}
