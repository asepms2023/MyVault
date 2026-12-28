// Pemakaian penyimpanan di menu samping. Dimuat sekali, dan lagi setelah ada unggahan atau Sampah dikosongkan.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from './api.service.js'
import { formatBytes } from './format.js'
import { usePrefs } from './PrefsContext.jsx'

export default function StorageMeter() {
  const { t, sLang } = usePrefs()
  const [vUse, setUse] = useState(null)
  useEffect(() => {
    let iTimer = 0
    const load = () => {
      clearTimeout(iTimer)
      iTimer = setTimeout(() => apiFetch('/vault/storage').then((v) => setUse(v.Files), () => {}), 600)
    }
    load()
    window.addEventListener('storage-changed', load)
    return () => {
      clearTimeout(iTimer)
      window.removeEventListener('storage-changed', load)
    }
  }, [])
  if (!vUse) return <div className="meter" aria-hidden="true" />
  return (
    <Link to="/settings/storage" className="meter">
      <span className="flex justify-between gap-2"><span>{t('storage')}</span><span className="tabular-nums">{t('ofSize', { a: formatBytes(vUse.Used, sLang), b: formatBytes(vUse.Limit, sLang) })}</span></span>
      <span className={`bar ${vUse.Pct >= 90 ? 'full' : ''}`}><span style={{ width: `${Math.max(1, vUse.Pct)}%` }} /></span>
    </Link>
  )
}
