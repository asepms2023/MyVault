// Satu file untuk penerima. onGone dipanggil bila link berakhir atau file disembunyikan di tengah jalan.
import { useEffect, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { saveBlob } from '../vault/saveBlob.js'
import { fetchDecrypted } from '../vault/vaultCrypto.js'
import { tellDownload } from './zipFiles.js'
import Viewer from '../vault/Viewer.jsx'

export default function GuestFile({ sToken, vItem, sBack, onGone }) {
  const { t } = usePrefs()
  const [vFile, setFile] = useState(null)
  const [vBlob, setBlob] = useState(null)
  const [sError, setError] = useState('')
  useEffect(() => {
    let bGone = false
    async function load() {
      try {
        const v = await apiFetch(`/open/${encodeURIComponent(sToken)}/${encodeURIComponent(vItem.Code)}`)
        if (bGone) return
        setFile(v)
        const vNew = await fetchDecrypted(v.Url, v.Key, v.Mime)
        if (!bGone) setBlob(vNew)
      } catch (vErr) {
        if (bGone) return
        if (vErr.nHttp === 404 || vErr.nHttp === 410) onGone()
        else setError(vErr.nHttp === undefined ? t('openFailed') : vErr.message)
      }
    }
    load()
    return () => {
      bGone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sToken, vItem.Code])
  return <Viewer vFile={vFile ?? vItem} vBlob={vBlob} sError={sError} sBack={sBack} onDownload={() => (saveBlob(vBlob, vItem.Name), tellDownload(sToken, vItem.Code))} />
}
