// Tujuan QR & link pribadi (/o/kode): cari berkasnya, lalu langsung buka
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { apiFetch } from '../../shared/api.service.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'

export default function LinkPage() {
  const { t } = usePrefs()
  const { sCode } = useParams()
  const [vTo, setTo] = useState(null)
  const [sError, setError] = useState('')
  useEffect(() => {
    apiFetch(`/vault/links/${encodeURIComponent(sCode)}`).then(setTo, (vErr) => setError(vErr.message))
  }, [sCode])
  if (vTo) return <Navigate to={`/${vTo.Type === 'FOLDER' ? 'folder' : 'file'}/${vTo.Id}`} replace />
  if (!sError) return null
  return (
    <div className="card empty">
      <h1 className="text-xl font-semibold">{sError}</h1>
      <p className="mt-1 text-muted">{t('notFoundHint')}</p>
      <Link to="/" className="link">{t('toFiles')}</Link>
    </div>
  )
}
