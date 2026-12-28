// =========================
// TABEL: saring, urut, dan bagi per halaman. Semuanya diingat selama aplikasi terbuka.
// Mulai 5 baris; pilihan 3/5/10/50/100, "Tampilkan lebih banyak", sebelumnya, berikutnya.
// =========================
import { useMemo } from 'react'
import { useSticky } from '../sticky.js'
import { filterRows, isOn, sortRows, valuesOf, vNONE } from './tableRules.js'

export const aSIZES = [3, 5, 10, 50, 100]
const vFIRST = { nSize: 5, nFrom: 0, nShow: 5 }

export default function useTable(aRows, aCols, sKey, { fnGroup, vSortFirst = null } = {}) {
  const [vF, setF] = useSticky(`tabel:${sKey}`, vSortFirst ? { ...vNONE, vSort: vSortFirst } : vNONE)
  const [vP, setP] = useSticky(`baris:${sKey}`, vFIRST)
  const aOut = useMemo(() => sortRows(filterRows(aRows, aCols, vF.vCols), aCols, vF.vSort, fnGroup), [aRows, aCols, vF, fnGroup])

  const nAll = aOut.length
  const nFrom = vP.nFrom < nAll ? vP.nFrom : Math.max(0, Math.ceil(nAll / vP.nSize) - 1) * vP.nSize // baris berkurang: mundur ke halaman yang ada
  const nTo = Math.min(nAll, nFrom + vP.nShow)
  const top = () => setP((v) => ({ ...v, nFrom: 0, nShow: v.nSize }))
  const change = (pNext) => (setF(pNext), top())
  const setCol = (pKey, pFilter) => change((v) => {
    const vCols = { ...v.vCols }
    if (isOn(pFilter)) vCols[pKey] = pFilter
    else delete vCols[pKey]
    return { ...v, vCols }
  })
  return {
    aCols, aOut, aPage: aOut.slice(nFrom, nTo), vF, setCol,
    setSort: (pSort) => change((v) => ({ ...v, vSort: pSort })),
    clear: () => change(vNONE),
    clearFilters: () => change((v) => ({ ...v, vCols: {} })),
    aOn: aCols.filter((c) => isOn(vF.vCols[c.sKey])),
    values: (pCol) => valuesOf(pCol, filterRows(aRows, aCols, vF.vCols, pCol.sKey)),
    nRows: aRows.length,
    vPager: {
      nAll, nFrom, nTo, nSize: vP.nSize,
      setSize: (n) => setP({ nSize: n, nFrom: 0, nShow: n }),
      more: () => setP((v) => ({ ...v, nFrom, nShow: v.nShow + v.nSize })),
      prev: () => setP((v) => ({ ...v, nFrom: Math.max(0, nFrom - v.nSize), nShow: v.nSize })),
      next: () => setP((v) => ({ ...v, nFrom: nTo, nShow: v.nSize })),
    },
  }
}
