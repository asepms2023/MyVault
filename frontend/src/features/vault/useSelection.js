// =========================
// MEMILIH BANYAK BERKAS: kotak centang, Ctrl+klik, Shift+klik (rentang), Ctrl+A
// =========================
import { useCallback, useMemo, useRef, useState } from 'react'

// Link Bagikan di Sampah ditampilkan seperti folder, tetapi jenisnya SHARE
const kindOf = (pItem, pFolder) => (pItem.Type === 'SHARE' ? 'SHARE' : pFolder ? 'FOLDER' : 'FILE')
export const keyOf = (pItem, pFolder) => `${kindOf(pItem, pFolder)}:${pItem.Id}`

export default function useSelection(pFolders, pFiles) {
  const [aKeys, setKeys] = useState([])
  const sAnchor = useRef('')
  // Urutan sesuai tampilan, dipakai untuk memilih rentang
  const aRows = useMemo(
    () => [...pFolders.map((v) => ({ sKey: keyOf(v, true), vItem: v, bFolder: true })), ...pFiles.map((v) => ({ sKey: keyOf(v, false), vItem: v, bFolder: false }))],
    [pFolders, pFiles],
  )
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
  const clear = useCallback(() => setKeys([]), [])
  return { aPicked, isPicked: (pKey) => aKeys.includes(pKey), toggle, selectAll, clear }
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
