// Memuat keterangan file, lalu mengambil dan membuka enkripsinya di browser
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { fetchDecrypted } from './vaultCrypto.js'

export default function useFile(iFile, runLoad) {
  const [vFile, setFile] = useState(null)
  const [vBlob, setBlob] = useState(null)
  const [bFailed, setFailed] = useState(false)

  const load = useCallback(async () => {
    const vNew = await apiFetch(`/vault/files/${iFile}`)
    setFile(vNew)
    return vNew
  }, [iFile])

  useEffect(() => {
    let bGone = false
    setFile(null)
    setBlob(null)
    setFailed(false)
    runLoad(async () => {
      const v = await load()
      try {
        const vNew = await fetchDecrypted(v.Url, v.Key, v.Mime)
        if (!bGone) setBlob(vNew)
      } catch {
        if (!bGone) setFailed(true)
      }
    })
    return () => {
      bGone = true
    }
  }, [load, runLoad])
  return { vFile, vBlob, bFailed, load }
}
