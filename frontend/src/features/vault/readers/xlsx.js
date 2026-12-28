// =========================
// EXCEL (.xlsx) -> tabel dengan format: tebal, warna, rata kanan/tengah, sel gabungan, lebar kolom, format angka & tanggal
// Hasil rumus memakai nilai terakhir yang disimpan Excel; rumusnya tidak dihitung ulang.
// =========================
import numberText, { formatOf } from './numFormat.js'
import { all, kid, kids, openZip, themeColors, tint } from './zip.js'

const nMAX_COLS = 200
const nMAX_ROWS = 50000
const aTHEME = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink']

// "BC12" -> [baris, kolom], dari 0
function place(pRef) {
  const [, sCol, sRow] = /^([A-Z]+)(\d+)$/.exec(pRef) ?? []
  return sCol ? [Number(sRow) - 1, [...sCol].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1] : [0, 0]
}

function readStyles(pDoc, pTheme) {
  const color = (v) => {
    if (!v) return undefined
    if (v.getAttribute('rgb')) return `#${v.getAttribute('rgb').slice(-6)}`
    if (v.getAttribute('theme')) return pTheme[aTHEME[v.getAttribute('theme')]] && tint(pTheme[aTHEME[v.getAttribute('theme')]], Number(v.getAttribute('tint') ?? 0))
    return undefined
  }
  const vRoot = pDoc?.documentElement
  const vCustom = Object.fromEntries(all(kid(vRoot, 'numFmts'), 'numFmt').map((v) => [v.getAttribute('numFmtId'), v.getAttribute('formatCode')]))
  const on = (v) => Boolean(v) && v.getAttribute('val') !== '0'
  const aFonts = kids(kid(vRoot, 'fonts'), 'font').map((v) => ({
    ...(on(kid(v, 'b')) && { fontWeight: 700 }), ...(on(kid(v, 'i')) && { fontStyle: 'italic' }),
    ...((kid(v, 'u') || on(kid(v, 'strike'))) && { textDecoration: kid(v, 'u') ? 'underline' : 'line-through' }),
    ...(color(kid(v, 'color')) && { color: color(kid(v, 'color')) }),
    ...(Number(kid(v, 'sz')?.getAttribute('val')) > 12 && { fontSize: `${Math.min(28, Number(kid(v, 'sz').getAttribute('val')) * 1.2)}px` }),
  }))
  const aFills = kids(kid(vRoot, 'fills'), 'fill').map((v) => {
    const vPattern = kid(v, 'patternFill')
    return vPattern?.getAttribute('patternType') === 'solid' && color(kid(vPattern, 'fgColor')) ? { backgroundColor: color(kid(vPattern, 'fgColor')) } : {}
  })
  return kids(kid(vRoot, 'cellXfs'), 'xf').map((v) => {
    const vAlign = kid(v, 'alignment')
    const sSide = vAlign?.getAttribute('horizontal')
    return {
      sFormat: formatOf(v.getAttribute('numFmtId'), vCustom),
      vStyle: { ...aFonts[v.getAttribute('fontId')], ...aFills[v.getAttribute('fillId')], ...(['left', 'center', 'right'].includes(sSide) && { textAlign: sSide }), ...(vAlign?.getAttribute('wrapText') === '1' && { whiteSpace: 'pre-wrap' }) },
    }
  })
}

function readSheet(pDoc, aStrings, aStyles, pLocale, p1904) {
  const vRoot = pDoc.documentElement
  const aWidths = []
  for (const v of kids(kid(vRoot, 'cols'), 'col')) {
    const nTo = Math.min(nMAX_COLS, Number(v.getAttribute('max')))
    for (let i = Number(v.getAttribute('min')) - 1; i < nTo; i += 1) aWidths[i] = v.getAttribute('hidden') === '1' ? 0 : Math.round(Number(v.getAttribute('width') ?? 9) * 7.5)
  }
  const aRows = []
  let nCols = 0
  let nNext = 0
  let bCut = false
  for (const vRow of kids(kid(vRoot, 'sheetData'), 'row')) {
    const nRow = Number(vRow.getAttribute('r') ?? nNext + 1) - 1
    nNext = nRow + 1
    if (nRow >= nMAX_ROWS) {
      bCut = true
      break
    }
    const aCells = []
    let nCol = -1
    for (const v of kids(vRow, 'c')) {
      nCol = v.getAttribute('r') ? place(v.getAttribute('r'))[1] : nCol + 1
      if (nCol >= nMAX_COLS) break
      const { sFormat = '', vStyle } = aStyles[v.getAttribute('s') ?? 0] ?? {}
      const sType = v.getAttribute('t')
      const sRaw = kid(v, 'v')?.textContent
      const bNum = sRaw !== undefined && (!sType || sType === 'n')
      let s = ''
      if (sType === 's') s = aStrings[sRaw] ?? ''
      else if (sType === 'inlineStr') s = all(kid(v, 'is'), 't').map((x) => x.textContent).join('')
      else if (sType === 'b') s = sRaw === '1' ? 'TRUE' : 'FALSE'
      else if (bNum) s = numberText(Number(sRaw), sFormat, pLocale, p1904)
      else s = sRaw ?? ''
      aCells[nCol] = { s, bNum, vStyle: vStyle && Object.keys(vStyle).length ? vStyle : undefined }
      if (s || vStyle?.backgroundColor) nCols = Math.max(nCols, nCol + 1)
    }
    aRows[nRow] = aCells
  }
  while (aRows.length && !(aRows[aRows.length - 1] ?? []).some((v) => v?.s || v?.vStyle?.backgroundColor)) aRows.pop()
  for (let i = 0; i < aRows.length; i += 1) aRows[i] ??= []
  // Sel gabungan: sel pertama melebar, sisanya disembunyikan
  for (const v of kids(kid(vRoot, 'mergeCells'), 'mergeCell')) {
    const [[r1, c1], [r2, c2]] = v.getAttribute('ref').split(':').map(place)
    if (r1 >= aRows.length || c1 >= nMAX_COLS || (r2 - r1 + 1) * (c2 - c1 + 1) > 20000) continue
    for (let r = r1; r <= Math.min(r2, aRows.length - 1); r += 1) for (let c = c1; c <= Math.min(c2, nMAX_COLS - 1); c += 1) if (r !== r1 || c !== c1) aRows[r][c] = { bHide: true }
    aRows[r1][c1] = { s: '', ...aRows[r1][c1], nCol: Math.min(c2, nMAX_COLS - 1) - c1 + 1, nRow: Math.min(r2, aRows.length - 1) - r1 + 1 }
    nCols = Math.max(nCols, Math.min(c2, nMAX_COLS - 1) + 1)
  }
  return { aRows, nCols, aWidths, bCut }
}

export default async function readXlsx(pBlob, pLang) {
  const { xml, rels } = await openZip(pBlob, /^xl\/(workbook\.xml|styles\.xml|sharedStrings\.xml|theme\/theme\d*\.xml|worksheets\/[^/]+\.xml|_rels\/workbook\.xml\.rels)$/)
  const vBook = xml('xl/workbook.xml')
  if (!vBook) throw new Error('bukan xlsx')
  const vRels = rels('xl/workbook.xml')
  const find = (pType) => Object.values(vRels).find((v) => v.sType === pType)?.sPath
  const aStrings = kids(xml(find('sharedStrings') ?? 'xl/sharedStrings.xml')?.documentElement, 'si').map((v) => kids(v).filter((x) => x.localName !== 'rPh').flatMap((x) => (x.localName === 't' ? [x] : all(x, 't'))).map((x) => x.textContent).join(''))
  const aStyles = readStyles(xml(find('styles') ?? 'xl/styles.xml'), themeColors(xml(find('theme') ?? 'xl/theme/theme1.xml')))
  const b1904 = all(vBook, 'workbookPr')[0]?.getAttribute('date1904') === '1'
  const sLocale = pLang === 'EN' ? 'en-GB' : 'id-ID'
  const aSheets = []
  for (const v of all(vBook, 'sheet')) {
    if (/hidden/i.test(v.getAttribute('state') ?? '')) continue
    const vRel = vRels[v.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? v.getAttribute('r:id')]
    const sPath = vRel?.sPath
    if (vRel?.sType !== 'worksheet' || !sPath) continue
    let vDone = null // dibaca saat lembarnya dibuka
    aSheets.push({ sName: v.getAttribute('name'), load: () => (vDone ??= readSheet(xml(sPath), aStrings, aStyles, sLocale, b1904)) })
  }
  return { aSheets }
}
