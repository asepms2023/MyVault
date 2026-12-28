// Mengunggah file ke satu barang, satu per satu. pFiles: [{ file, sType }]. Yang gagal dilaporkan; yang lain tetap jalan.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../shared/AuthContext.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import { setUploads } from '../../shared/useLang.js'
import { rejectReason, uploadOne } from '../vault/uploadFiles.js'

const extOf = (pFile) => (pFile.name.includes('.') ? `.${pFile.name.split('.').pop()}` : '')

export default function useWarrantyUpload() {
  const { t } = usePrefs()
  const toast = useToast()
  const { markActive } = useAuth()
  const [vWork, setWork] = useState(null) // { n, m, nPct }
  const vStop = useRef(null)
  useEffect(() => {
    vStop.current = new AbortController()
    return () => vStop.current.abort()
  }, [])

  // File yang jenis atau ukurannya tidak didukung ditolak sejak dipilih
  const accept = useCallback((pFiles, sType) => [...pFiles].filter((f) => {
    const sWhy = rejectReason(f)
    if (sWhy) toast.error(`${f.name}: ${t(sWhy, { ext: extOf(f) })}`)
    return !sWhy
  }).map((file) => ({ file, sType })), [t, toast])

  const send = useCallback(async (pId, pFiles) => {
    setUploads(pFiles.length)
    let nDone = 0
    try {
      for (const [i, { file, sType }] of pFiles.entries()) {
        setWork({ n: i + 1, m: pFiles.length, nPct: 0 })
        try {
          await uploadOne(file, { iWarranty: pId, sDocType: sType }, vStop.current.signal, (n) => (markActive(), setWork({ n: i + 1, m: pFiles.length, nPct: Math.round(n * 100) })))
          nDone += 1
        } catch (vErr) {
          if (vStop.current.signal.aborted) break
          toast.error(`${file.name}: ${t(vErr.message)}`)
        }
      }
    } finally {
      setUploads(0)
      setWork(null)
      if (nDone) window.dispatchEvent(new Event('storage-changed'))
    }
    return nDone
  }, [markActive, t, toast])
  return { vWork, accept, send, sWork: vWork ? t('uploadingOf', { n: vWork.n, m: vWork.m, p: vWork.nPct }) : '' }
}
