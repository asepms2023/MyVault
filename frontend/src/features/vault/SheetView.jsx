// =========================
// CSV & EXCEL seperti di aplikasi spreadsheet: huruf kolom, nomor baris, judul menempel, tab lembar di bawah
// Selalu di atas kertas putih, supaya warna sel dari Excel tetap benar di tema gelap.
// =========================
import { useEffect, useMemo, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button } from '../../shared/ui.jsx'
import readCsv from './readers/csv.js'
import readXlsx from './readers/xlsx.js'

const nSTEP = 200
const vSEP = { ',': ',', ';': ';', '\t': 'Tab', '|': '|' }

function letter(n) {
  let s = ''
  for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s
  return s
}

export default function SheetView({ vBlob, sExt, nZoom = 1 }) {
  const { t, sLang } = usePrefs()
  const [vBook, setBook] = useState(null)
  const [nSheet, setSheet] = useState(0)
  const [nRows, setRows] = useState(nSTEP)
  const [sError, setError] = useState('')
  useEffect(() => {
    let bGone = false
    const read = sExt === 'csv' ? readCsv : readXlsx
    read(vBlob, sLang).then((v) => !bGone && setBook(v), (vErr) => !bGone && setError(vErr.message === 'fileTooBig' ? 'fileTooBig' : 'noPreview'))
    return () => {
      bGone = true
    }
  }, [vBlob, sExt, sLang])
  const vSheet = useMemo(() => {
    const v = vBook?.aSheets[nSheet]
    try {
      return v?.load ? v.load() : v
    } catch {
      return null
    }
  }, [vBook, nSheet])
  if (sError) return <p className="preview-note">{t(sError)}</p>
  if (!vBook) return <p className="preview-note">{t('opening')}</p>
  if (!vSheet) return <p className="preview-note">{t('noPreview')}</p>
  const { aRows, nCols, aWidths } = vSheet
  const aCols = Array.from({ length: nCols }, (_, i) => i).filter((i) => aWidths[i] !== 0)
  const nLeft = aRows.length - nRows
  return (
    <div className="sheet-view">
      {!aRows.length ? <p className="preview-note">{t('sheetEmpty')}</p> : (
        <div className="sheet" tabIndex={0} role="region" aria-label={vBook.aSheets[nSheet].sName || 'CSV'}>
          <table style={{ zoom: nZoom }}>
            <colgroup><col style={{ width: 48 }} />{aCols.map((i) => <col key={i} style={aWidths[i] ? { width: aWidths[i] } : undefined} />)}</colgroup>
            <thead><tr><th className="corner" />{aCols.map((i) => <th key={i} scope="col">{letter(i)}</th>)}</tr></thead>
            <tbody>
              {aRows.slice(0, nRows).map((aRow, r) => (
                <tr key={r}>
                  <th scope="row">{r + 1}</th>
                  {aCols.map((c) => {
                    const v = aRow[c]
                    if (v?.bHide) return null
                    return <td key={c} colSpan={v?.nCol} rowSpan={v?.nRow > 1 ? Math.min(v.nRow, nRows - r) : undefined} className={v?.bNum ? 'num' : undefined} style={v?.vStyle}>{v?.s}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {vBook.aSheets.length > 1 && (
        <div className="sheet-tabs" role="tablist">
          {vBook.aSheets.map((v, i) => <button key={v.sName} type="button" role="tab" aria-selected={i === nSheet} onClick={() => (setSheet(i), setRows(nSTEP))}>{v.sName}</button>)}
        </div>
      )}
      <div className="preview-foot">
        <span>{t('sheetInfo', { n: aRows.length.toLocaleString(sLang === 'EN' ? 'en-GB' : 'id-ID'), m: nCols })}{vSheet.bCut && '+'}. {vBook.sSep ? t('csvNote', { s: vSEP[vBook.sSep] ?? vBook.sSep }) : t('sheetNote')}</span>
        {nLeft > 0 && <Button sKind="plain" className="btn-sm" onClick={() => setRows((n) => n + 500)}>{t('sheetNext', { n: Math.min(500, nLeft) })}</Button>}
      </div>
    </div>
  )
}
