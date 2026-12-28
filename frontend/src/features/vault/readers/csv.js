// =========================
// CSV -> tabel. Pemisah (koma, titik koma, tab, |) dan jenis huruf dikenali otomatis.
// Isi sel selalu ditampilkan sebagai teks biasa; rumus seperti =CMD() tidak pernah dijalankan.
// =========================
function decode(pBytes) {
  if (pBytes[0] === 0xff && pBytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(pBytes)
  if (pBytes[0] === 0xfe && pBytes[1] === 0xff) return new TextDecoder('utf-16be').decode(pBytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(pBytes)
  } catch {
    return new TextDecoder('windows-1252').decode(pBytes) // CSV lama dari Excel
  }
}

export function parse(pText, pSep) {
  const aRows = []
  let aRow = []
  let sCell = ''
  let bQuote = false
  for (let i = 0; i < pText.length; i += 1) {
    const c = pText[i]
    if (bQuote) {
      if (c !== '"') sCell += c
      else if (pText[i + 1] === '"') {
        sCell += '"'
        i += 1
      } else bQuote = false
    } else if (c === '"' && !sCell) bQuote = true
    else if (c === pSep) {
      aRow.push(sCell)
      sCell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && pText[i + 1] === '\n') i += 1
      aRow.push(sCell)
      aRows.push(aRow)
      aRow = []
      sCell = ''
    } else sCell += c
  }
  if (sCell || aRow.length) aRows.push([...aRow, sCell])
  return aRows
}

// Pemisah yang paling sering menghasilkan jumlah kolom yang sama di baris-baris awal
export function findSep(pText) {
  const sFirst = pText.slice(0, 20000)
  const vHint = /^sep=(.)\r?\n/i.exec(sFirst)
  if (vHint) return vHint[1]
  let vBest = { sSep: ',', nScore: 0 }
  for (const sSep of [',', ';', '\t', '|']) {
    const aCounts = parse(sFirst, sSep).slice(0, 30).filter((a) => a.length > 1 || a[0]).map((a) => a.length)
    const vTimes = {}
    aCounts.forEach((n) => (vTimes[n] = (vTimes[n] ?? 0) + 1))
    const nScore = Math.max(0, ...Object.entries(vTimes).filter(([n]) => Number(n) > 1).map(([n, k]) => (k / aCounts.length) * 100 + Math.min(Number(n), 30)))
    if (nScore > vBest.nScore) vBest = { sSep, nScore }
  }
  return vBest.sSep
}

const isNumber = (s) => /^[-+]?(Rp\.?\s?|\$\s?)?\d[\d.,]*\s?%?$/.test(s.trim())

export default async function readCsv(pBlob) {
  const sText = decode(new Uint8Array(await pBlob.arrayBuffer())).replace(/^\uFEFF/, '')
  const sSep = findSep(sText)
  const aRows = parse(sText.replace(/^sep=.\r?\n/i, ''), sSep)
  while (aRows.length && aRows[aRows.length - 1].every((s) => !s.trim())) aRows.pop()
  // Baris pertama ditebalkan bila seluruhnya judul (bukan angka)
  const bHead = aRows.length > 1 && aRows[0].every((s) => s.trim() && !isNumber(s))
  return {
    sSep,
    aSheets: [{ sName: '', aWidths: [], nCols: aRows.reduce((n, a) => Math.max(n, a.length), 0), aRows: aRows.map((a, i) => a.map((s) => ({ s, bNum: isNumber(s), vStyle: bHead && !i ? { fontWeight: 700, backgroundColor: '#eef4ff' } : undefined }))) }],
  }
}
