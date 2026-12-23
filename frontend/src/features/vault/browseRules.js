// =========================
// ATURAN MENYARING & MENGURUTKAN DAFTAR (dipakai panel Filter dan judul kolom)
// =========================
export const vNO_FILTER = { name: '', kind: '', since: '', until: '', size: '', sensitive: false, all: false }
export const aKINDS = [['', 'files'], ['FOLDER', 'folder'], ['PDF', 'file'], ['IMAGE', 'image'], ['DOC', 'file']]
export const aSIZES = ['', 'SMALL', 'MEDIUM', 'LARGE'] // < 1 MB, 1-10 MB, > 10 MB

const byName = (a, b) => a.Name.localeCompare(b.Name, undefined, { numeric: true, sensitivity: 'base' })
const byDate = (a, b) => new Date(a.Updated) - new Date(b.Updated)
const amount = (v) => v.Size ?? v.Count ?? 0 // folder: jumlah isinya
// Urutan dimatikan (bawaan): terbaru dulu, tanpa kolom yang ditandai
export const sNO_SORT = 'sortNone'
export const vSORTS = {
  [sNO_SORT]: (a, b) => byDate(b, a) || byName(a, b),
  sortDate: (a, b) => byDate(b, a) || byName(a, b),
  sortDateOld: (a, b) => byDate(a, b) || byName(a, b),
  sortName: byName,
  sortNameDesc: (a, b) => byName(b, a),
  sortSize: (a, b) => amount(b) - amount(a) || byName(a, b),
  sortSizeSmall: (a, b) => amount(a) - amount(b) || byName(a, b),
}

const toDay = (pDate) => new Date(pDate).toLocaleDateString('sv-SE') // YYYY-MM-DD waktu setempat
const sizeOf = (n) => (n < 1e6 ? 'SMALL' : n <= 1e7 ? 'MEDIUM' : 'LARGE')

// Ukuran dan tanda sensitif hanya dimiliki file, jadi folder disembunyikan saat filter itu dipakai
export function matches(pItem, pFolder, pFilter) {
  const f = pFilter
  if (f.kind && f.kind !== (pFolder ? 'FOLDER' : pItem.Kind)) return false
  if (f.name && !pItem.Name.toLowerCase().includes(f.name.trim().toLowerCase())) return false
  if (f.since && toDay(pItem.Updated) < f.since) return false
  if (f.until && toDay(pItem.Updated) > f.until) return false
  if (f.size && (pFolder || sizeOf(pItem.Size) !== f.size)) return false
  return !(f.sensitive && !pItem.Sensitive)
}

// Daftar filter yang sedang aktif, untuk label yang bisa dihapus satu per satu
export function activeFilters(pFilter) {
  const f = pFilter
  return [
    f.name && { sKey: 'name', vReset: { name: '' } },
    f.kind && { sKey: 'kind', vReset: { kind: '' } },
    (f.since || f.until) && { sKey: 'date', vReset: { since: '', until: '' } },
    f.size && { sKey: 'size', vReset: { size: '' } },
    f.sensitive && { sKey: 'sensitive', vReset: { sensitive: false } },
    f.all && { sKey: 'all', vReset: { all: false } },
  ].filter(Boolean)
}

export function countKinds(pFolders, pFiles) {
  const nKind = (pKind) => pFiles.filter((v) => v.Kind === pKind).length
  return { '': pFolders.length + pFiles.length, FOLDER: pFolders.length, PDF: nKind('PDF'), IMAGE: nKind('IMAGE'), DOC: nKind('DOC'), sensitive: pFiles.filter((v) => v.Sensitive).length }
}
