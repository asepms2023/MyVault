// =========================
// ATURAN SARING & URUT TABEL (dipakai semua daftar; sama dengan myfinaa shared/table/colTable.js)
// Kolom: { sKey, sLabel, sKind, get(baris), fmt?(nilai), by?(baris), aSortNames?, bNoSort? }
//   sKind 'list' : centang nilai unik, seperti AutoFilter Excel   -> { aSel }
//   sKind 'text' : mengandung kata                                -> { sText }
//   sKind 'date' : rentang tanggal (get mengembalikan tanggal ISO) -> { sSince, sUntil }
//   by           : nilai untuk mengurutkan bila berbeda dari get
// =========================
export const vNONE = { vCols: {}, vSort: null }

export const isOn = (pF) => Boolean(pF && (pF.aSel || pF.sText?.trim() || pF.sSince || pF.sUntil))
const toDay = (pDate) => new Date(pDate).toLocaleDateString('sv-SE') // YYYY-MM-DD waktu setempat

function passes(pCol, pF, pRow) {
  if (!isOn(pF)) return true
  const v = pCol.get(pRow)
  if (pCol.sKind === 'list') return pF.aSel.includes(v)
  if (pCol.sKind === 'text') return String(v ?? '').toLowerCase().includes(pF.sText.trim().toLowerCase())
  if (!v) return false
  const sDay = toDay(v)
  return !(pF.sSince && sDay < pF.sSince) && !(pF.sUntil && sDay > pF.sUntil)
}

// pExcept: kolom yang filternya diabaikan, untuk menghitung isi daftar centangnya sendiri
export function filterRows(pRows, pCols, pFilters, pExcept) {
  const aOn = pCols.filter((c) => c.sKey !== pExcept && isOn(pFilters[c.sKey]))
  return aOn.length ? pRows.filter((r) => aOn.every((c) => passes(c, pFilters[c.sKey], r))) : pRows
}

const isEmpty = (v) => v === null || v === undefined || v === ''
export function compare(a, b) {
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b) ? 0 : NaN
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

// fnGroup: kelompok yang selalu di atas (mis. folder sebelum file), apa pun urutannya
export function sortRows(pRows, pCols, pSort, fnGroup) {
  const vCol = pSort && pCols.find((c) => c.sKey === pSort.sKey)
  if (!vCol && !fnGroup) return pRows
  const by = vCol?.by ?? vCol?.get
  const nDir = pSort?.sDir === 'desc' ? -1 : 1
  return pRows.map((v, i) => ({ v, i })).sort((a, b) => {
    const nGroup = fnGroup ? fnGroup(a.v) - fnGroup(b.v) : 0
    if (nGroup || !vCol) return nGroup || a.i - b.i
    const [x, y] = [by(a.v), by(b.v)]
    const n = compare(x, y)
    return Number.isNaN(n) ? (isEmpty(x) ? 1 : -1) : n * nDir || a.i - b.i // yang kosong selalu di bawah
  }).map((o) => o.v)
}

// Nilai unik satu kolom: [[nilai, teks, jumlah]]
export function valuesOf(pCol, pRows) {
  const vCount = new Map()
  pRows.forEach((r) => vCount.set(pCol.get(r), (vCount.get(pCol.get(r)) ?? 0) + 1))
  const aAll = [...vCount].map(([v, n]) => [v, pCol.fmt ? pCol.fmt(v) : String(v), n])
  return pCol.aOrder ? aAll.sort((a, b) => pCol.aOrder.indexOf(a[0]) - pCol.aOrder.indexOf(b[0])) : aAll.sort((a, b) => compare(a[1], b[1]))
}
