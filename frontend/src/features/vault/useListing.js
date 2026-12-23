// =========================
// ISI DAFTAR: memuat folder atau hasil pencarian, lalu menyaring dan mengurutkan
// - Kotak pencarian : selalu mencari di semua folder
// - Filter          : daftar yang sedang tampil, atau semua folder bila dipilih
// =========================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { readLocal, writeLocal } from '../../shared/storage.js'
import { countKinds, matches, sNO_SORT, vNO_FILTER, vSORTS } from './browseRules.js'

export default function useListing({ iFolder, sRoot, runLoad, nVersion }) {
  const [vData, setData] = useState(null)
  const [sText, setText] = useState('')
  const [sQuery, setQuery] = useState('')
  const [vFilter, setFilter] = useState(vNO_FILTER)
  const [sSort, setSortKey] = useState(vSORTS[readLocal('MYV_SORT')] ? readLocal('MYV_SORT') : sNO_SORT)
  const nLoad = useRef(0)
  const bSearch = Boolean(sQuery || vFilter.all)

  // Tunggu ketikan berhenti sebentar sebelum mencari
  useEffect(() => {
    const iTimer = setTimeout(() => setQuery(sText.trim()), 300)
    return () => clearTimeout(iTimer)
  }, [sText])

  const load = useCallback(async () => {
    const n = ++nLoad.current
    const vNew = await apiFetch(bSearch ? `/vault/search?${new URLSearchParams({ q: sQuery })}` : `/vault/items?${iFolder ? `folder=${iFolder}` : `space=${sRoot}`}`)
    if (n !== nLoad.current) return // jawaban lama yang datang terlambat diabaikan
    setData((vOld) => (bSearch ? { ...vNew, Folder: vOld?.Folder, Path: vOld?.Path } : vNew))
  }, [bSearch, sQuery, iFolder, sRoot])

  useEffect(() => {
    setData(null)
    setText('')
    setQuery('')
    setFilter(vNO_FILTER)
  }, [iFolder, sRoot])

  useEffect(() => {
    runLoad(load)
  }, [load, nVersion, runLoad])

  const [aFolders, aFiles] = useMemo(
    () => [
      (vData?.Folders ?? []).filter((v) => matches(v, true, vFilter)).sort(vSORTS[sSort]),
      (vData?.Files ?? []).filter((v) => matches(v, false, vFilter)).sort(vSORTS[sSort]),
    ],
    [vData, vFilter, sSort],
  )
  const vCounts = useMemo(() => countKinds(vData?.Folders ?? [], vData?.Files ?? []), [vData])

  return {
    vData, load, bSearch, sQuery, sText, setText, vFilter, sSort, vCounts, aFolders, aFiles,
    setFilter: useCallback((pChange) => setFilter((v) => ({ ...v, ...pChange })), []),
    setSort: (pSort) => (setSortKey(pSort), writeLocal('MYV_SORT', pSort)),
  }
}
