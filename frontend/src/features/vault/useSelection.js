// =========================
// MEMILIH BANYAK BERKAS: kotak centang, Ctrl+klik, Shift+klik (rentang), Ctrl+A
// =========================
import { useCallback, useMemo, useRef, useState } from 'react'

// Link Bagikan, garansi, notifikasi, dan aktivitas di Sampah ditampilkan seperti folder, tetapi jenisnya tetap memakai Type
const kindOf = (pItem, pFolder) => (['SHARE', 'WARRANTY', 'NOTICE', 'ACTIVITY'].includes(pItem.Type) ? pItem.Type : pFolder ? 'FOLDER' : 'FILE')
export const keyOf = (pItem, pFolder) => `${kindOf(pItem, pFolder)}:${pItem.Id}`

// aRows: { sKey, vItem, bFolder } sesuai urutan tampilan, dipakai untuk memilih rentang
export default function useSelection(aRows) {
  const [aKeys, setKeys] = useState([])
  const sAnchor = useRef('')
  // Berkas yang sudah tidak tampil otomatis lepas dari pilihan
  const aPicked = useMemo(() => aRows.filter((v) => aKeys.includes(v.sKey)), [aRows, aKeys])

  const toggle = useCallback(
    (pKey, pRange) => {
      const [nFrom, nTo] = [aRows.findIndex((v) => v.sKey === sAnchor.current), aRows.findIndex((v) => v.sKey === pKey)]
      if (pRange && nFrom >= 0) {
        const aRange = aRows.slice(Math.min(nFrom, nTo), Math.max(nFrom, nTo) + 1).map((v) => v.sKey)
        setKeys((a) => [...new Set([...a, ...aRange])])
        return
      }
      sAnchor.current = pKey
      setKeys((a) => (a.includes(pKey) ? a.filter((s) => s !== pKey) : [...a, pKey]))
    },
    [aRows],
  )
  const selectAll = useCallback(() => setKeys(aRows.map((v) => v.sKey)), [aRows])
  // Kotak di judul tabel hanya mencakup baris yang sedang terlihat
  const setMany = useCallback((pRows, pOn) => {
    const aSome = pRows.map((v) => v.sKey)
    setKeys((a) => (pOn ? [...new Set([...a, ...aSome])] : a.filter((s) => !aSome.includes(s))))
  }, [])
  const clear = useCallback(() => setKeys([]), [])
  return { aPicked, isPicked: (pKey) => aKeys.includes(pKey), toggle, selectAll, setMany, clear }
}

// Keterangan lengkap dipakai untuk mengecek nama yang sama; ke server hanya kind, id, conflict (bulkApi.js)
export const toRefs = (pRows) => pRows.map((v) => ({
  kind: kindOf(v.vItem, v.bFolder),
  id: v.vItem.Id,
  name: v.vItem.Name,
  folderId: (v.bFolder ? v.vItem.ParentId : v.vItem.FolderId) ?? null,
  shared: v.vItem.Shared,
  size: v.vItem.Size,
  updated: v.vItem.Updated,
}))
