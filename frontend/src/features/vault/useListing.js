// =========================
// ISI DAFTAR: memuat folder, atau hasil pencarian di semua folder (termasuk Berkas Bersama)
// Penyaringan, urutan, dan pembagian halaman dikerjakan shared/table/useTable.js.
// =========================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { useSearch } from '../../shared/SearchContext.jsx'
import { useSticky } from '../../shared/sticky.js'
import { toRows } from './fileColumns.js'

export default function useListing({ iFolder, sRoot, runLoad, nVersion }) {
  const { sText, setText } = useSearch()
  const [vData, setData] = useState(null)
  const [sQuery, setQuery] = useState(sText.trim())
  const [bAll, setAll] = useSticky('berkas:semua', false)
  const nLoad = useRef(0)
  const sPlace = iFolder ? `folder:${iFolder}` : sRoot
  const sLast = useRef(sPlace)
  const bSearch = Boolean(sQuery || bAll)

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

  // Pindah folder: pencarian selesai. Saat halaman baru dibuka dari bar atas, ketikannya dipertahankan.
  useEffect(() => {
    if (sLast.current === sPlace) return
    sLast.current = sPlace
    setData(null)
    setText('')
    setQuery('')
    setAll(false)
  }, [sPlace, setText, setAll])

  useEffect(() => {
    runLoad(load)
  }, [load, nVersion, runLoad])

  // Tanpa urutan pilihan: yang terbaru diubah di atas
  const aRows = useMemo(() => toRows(...[vData?.Folders, vData?.Files].map((a) => [...(a ?? [])].sort((x, y) => new Date(y.Updated) - new Date(x.Updated)))), [vData])
  return { vData, load, bSearch, sQuery, sText, setText, bAll, setAll, aRows, sPlace }
}
